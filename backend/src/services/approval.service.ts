import type {
  ApprovalStatus,
  ApprovalType,
  Prisma,
  Role
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import type { AuthPayload } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { lockApprovalRequest } from "../utils/locks.js";
import { buildAppUrl, sendMail } from "./mail.service.js";
import {
  managersOfEmployee,
  notifyRoles,
  notifyUsers
} from "./notification.service.js";

type Tx = Prisma.TransactionClient;

export type StepRole = "MANAGER" | "HR_ADMIN" | "SUPER_ADMIN";

export interface PolicyStep {
  role: StepRole;
  /** Only add this step when the request is at least this many days long. */
  minDays?: number;
  /** Only add this step when the request amount (INR) is at least this much. */
  minAmount?: number;
}

export const DEFAULT_POLICIES: Record<ApprovalType, PolicyStep[]> = {
  LEAVE: [{ role: "MANAGER" }, { role: "HR_ADMIN", minDays: 4 }],
  ATTENDANCE_REGULARIZATION: [{ role: "MANAGER" }],
  EXPENSE: [{ role: "MANAGER" }, { role: "HR_ADMIN", minAmount: 10000 }]
};

export const APPROVAL_LABELS: Record<ApprovalType, string> = {
  LEAVE: "Leave request",
  ATTENDANCE_REGULARIZATION: "Attendance regularisation",
  EXPENSE: "Expense claim"
};

const OUTCOME_LINKS: Record<ApprovalType, string> = {
  LEAVE: "/leave",
  ATTENDANCE_REGULARIZATION: "/attendance",
  EXPENSE: "/expenses"
};

/** Domain modules register what should happen when a request is decided. */
export interface ApprovalHandler {
  onApproved: (tx: Tx, entityId: string) => Promise<void>;
  onRejected: (tx: Tx, entityId: string) => Promise<void>;
  onCancelled: (tx: Tx, entityId: string) => Promise<void>;
}

const handlers = new Map<ApprovalType, ApprovalHandler>();

export const registerApprovalHandler = (
  type: ApprovalType,
  handler: ApprovalHandler
) => {
  handlers.set(type, handler);
};

const getHandler = (type: ApprovalType) => {
  const handler = handlers.get(type);
  if (!handler) throw new ApiError(500, `No approval handler for ${type}`);
  return handler;
};

export const getPolicySteps = async (
  tenantId: string,
  type: ApprovalType
): Promise<PolicyStep[]> => {
  const policy = await prisma.approvalPolicy.findUnique({
    where: { tenantId_type: { tenantId, type } }
  });

  return policy
    ? (policy.steps as unknown as PolicyStep[])
    : DEFAULT_POLICIES[type];
};

interface SubmitParams {
  tenantId: string;
  type: ApprovalType;
  entityType: string;
  entityId: string;
  requester: {
    employeeId: string;
    userId: string | null;
    name: string;
  };
  summary: string;
  payload?: Prisma.InputJsonValue;
  /** Size of the request in days; used by `minDays` policy conditions. */
  days?: number;
  /** Request amount in INR; used by `minAmount` policy conditions. */
  amount?: number;
}

/**
 * Builds the step chain for a new request from the tenant's policy.
 * - steps whose `minDays` condition is not met are left out
 * - a MANAGER step with no assigned manager is escalated to HR_ADMIN
 *   (or dropped if an HR step already follows)
 */
export const submitApproval = async (tx: Tx, params: SubmitParams) => {
  const policy = await getPolicySteps(params.tenantId, params.type);
  const days = params.days ?? 0;
  const amount = params.amount ?? 0;

  const applicable = policy.filter(
    (step) =>
      (!step.minDays || days >= step.minDays) &&
      (!step.minAmount || amount >= step.minAmount)
  );

  const assignments = await tx.managerAssignment.count({
    where: {
      employeeId: params.requester.employeeId,
      manager: { isActive: true }
    }
  });

  const roles: StepRole[] = [];
  applicable.forEach((step, index) => {
    if (step.role === "MANAGER" && assignments === 0) {
      const hrFollows = applicable
        .slice(index + 1)
        .some((next) => next.role !== "MANAGER");
      if (!hrFollows) roles.push("HR_ADMIN");
      return;
    }
    roles.push(step.role);
  });

  if (roles.length === 0) roles.push("HR_ADMIN");

  const request = await tx.approvalRequest.create({
    data: {
      tenantId: params.tenantId,
      type: params.type,
      entityType: params.entityType,
      entityId: params.entityId,
      requesterEmployeeId: params.requester.employeeId,
      requesterUserId: params.requester.userId,
      summary: params.summary,
      payload: params.payload,
      currentStep: 1,
      steps: {
        create: roles.map((role, index) => ({
          order: index + 1,
          approverRole: role,
          status: index === 0 ? ("PENDING" as const) : ("WAITING" as const)
        }))
      }
    },
    include: { steps: true }
  });

  return { request, firstRole: roles[0]! };
};

/** Tell the right people (in-app) that a step needs their attention. */
export const notifyStepApprovers = async (
  tenantId: string,
  role: StepRole,
  requesterEmployeeId: string,
  requesterName: string,
  title: string
) => {
  const payload = {
    title,
    body: `${requesterName} is waiting for your decision.`,
    link: "/approvals",
    kind: "APPROVAL"
  };

  if (role === "MANAGER") {
    const managerIds = await managersOfEmployee(requesterEmployeeId);
    await notifyUsers(managerIds, { ...payload, tenantId });
    return;
  }

  await notifyRoles(
    tenantId,
    role === "HR_ADMIN" ? ["HR_ADMIN", "SUPER_ADMIN"] : ["SUPER_ADMIN"],
    payload
  );
};

/** Whether `actor` may decide the currently pending step of a request. */
export const canActOnStep = async (
  actor: AuthPayload,
  request: {
    tenantId: string;
    requesterUserId: string | null;
    requesterEmployeeId: string;
  },
  stepRole: Role
) => {
  if (request.tenantId !== actor.tenantId) return false;
  if (request.requesterUserId && request.requesterUserId === actor.userId) {
    return false; // nobody approves their own request
  }

  if (actor.role === "SUPER_ADMIN") return true;

  if (stepRole === "HR_ADMIN") return actor.role === "HR_ADMIN";

  if (stepRole === "MANAGER") {
    if (actor.role !== "MANAGER") return false;
    const assignment = await prisma.managerAssignment.findFirst({
      where: {
        managerId: actor.userId,
        employeeId: request.requesterEmployeeId
      },
      select: { id: true }
    });
    return Boolean(assignment);
  }

  return false;
};

export const decideApproval = async (
  requestId: string,
  actor: AuthPayload,
  decision: "APPROVED" | "REJECTED",
  comment?: string
) => {
  const outcome = await prisma.$transaction(async (tx) => {
    // Two approvers deciding at once must not both get through.
    await lockApprovalRequest(tx, requestId);

    const request = await tx.approvalRequest.findFirst({
      where: { id: requestId, tenantId: actor.tenantId },
      include: { steps: { orderBy: { order: "asc" } } }
    });

    if (!request) throw new ApiError(404, "Approval request not found");
    if (request.status !== "PENDING") {
      throw new ApiError(409, `This request is already ${request.status.toLowerCase()}`);
    }

    const step = request.steps.find((s) => s.status === "PENDING");
    if (!step) throw new ApiError(409, "No pending step on this request");

    const allowed = await canActOnStep(actor, request, step.approverRole);
    if (!allowed) {
      throw new ApiError(403, "You cannot decide this request");
    }

    if (decision === "REJECTED" && (!comment || comment.trim().length < 3)) {
      throw new ApiError(400, "Please give a reason when rejecting");
    }

    await tx.approvalStep.update({
      where: { id: step.id },
      data: {
        status: decision,
        actedById: actor.userId,
        comment: comment?.trim() || null,
        actedAt: new Date()
      }
    });

    let finalStatus: ApprovalStatus = "PENDING";
    let nextRole: StepRole | null = null;

    if (decision === "REJECTED") {
      finalStatus = "REJECTED";
      await tx.approvalStep.updateMany({
        where: { requestId, status: "WAITING" },
        data: { status: "SKIPPED" }
      });
      await getHandler(request.type).onRejected(tx, request.entityId);
    } else {
      const next = request.steps.find(
        (s) => s.order > step.order && s.status === "WAITING"
      );

      if (next) {
        await tx.approvalStep.update({
          where: { id: next.id },
          data: { status: "PENDING" }
        });
        nextRole = next.approverRole as StepRole;
        await tx.approvalRequest.update({
          where: { id: requestId },
          data: { currentStep: next.order }
        });
      } else {
        finalStatus = "APPROVED";
        await getHandler(request.type).onApproved(tx, request.entityId);
      }
    }

    if (finalStatus !== "PENDING") {
      await tx.approvalRequest.update({
        where: { id: requestId },
        data: { status: finalStatus, decidedAt: new Date() }
      });
    }

    return { request, finalStatus, nextRole };
  });

  // ---- side effects after the transaction commits ----
  const { request, finalStatus, nextRole } = outcome;
  const label = APPROVAL_LABELS[request.type];

  if (nextRole) {
    await notifyStepApprovers(
      request.tenantId,
      nextRole,
      request.requesterEmployeeId,
      request.summary,
      `${label} needs your approval`
    );
  }

  if (finalStatus !== "PENDING") {
    await notifyRequesterOfOutcome(request, finalStatus, comment);
  }

  // An approved expense still needs paying out: tell finance (HR) to do it.
  if (request.type === "EXPENSE" && finalStatus === "APPROVED") {
    await notifyRoles(request.tenantId, ["HR_ADMIN", "SUPER_ADMIN"], {
      title: "Expense approved - ready for payout",
      body: request.summary,
      link: "/expenses",
      kind: "INFO"
    });
  }

  return { requestId, status: finalStatus };
};

const notifyRequesterOfOutcome = async (
  request: {
    id: string;
    tenantId: string;
    type: ApprovalType;
    summary: string;
    requesterUserId: string | null;
    requesterEmployeeId: string;
  },
  status: ApprovalStatus,
  comment?: string
) => {
  const label = APPROVAL_LABELS[request.type];
  const verb = status === "APPROVED" ? "approved" : "rejected";

  if (request.requesterUserId) {
    await notifyUsers([request.requesterUserId], {
      tenantId: request.tenantId,
      title: `${label} ${verb}`,
      body: request.summary,
      link: OUTCOME_LINKS[request.type],
      kind: status === "APPROVED" ? "SUCCESS" : "WARNING"
    });
  }

  const employee = await prisma.employee.findUnique({
    where: { id: request.requesterEmployeeId },
    select: { email: true, firstName: true }
  });

  if (employee?.email) {
    await sendMail({
      tenantId: request.tenantId,
      to: employee.email,
      kind: `${request.type}_${status}`,
      subject: `${label} ${verb}`,
      content: {
        heading: `Your ${label.toLowerCase()} was ${verb}`,
        paragraphs: [
          `Hi ${employee.firstName},`,
          request.summary,
          ...(comment ? [`Comment: ${comment}`] : [])
        ],
        ctaLabel: "Open VeriDesk",
        ctaUrl: buildAppUrl(OUTCOME_LINKS[request.type])
      }
    });
  }
};

export const cancelApproval = async (
  requestId: string,
  actor: AuthPayload
) => {
  await prisma.$transaction(async (tx) => {
    await lockApprovalRequest(tx, requestId);

    const request = await tx.approvalRequest.findFirst({
      where: { id: requestId, tenantId: actor.tenantId }
    });

    if (!request) throw new ApiError(404, "Approval request not found");
    if (request.status !== "PENDING") {
      throw new ApiError(409, "Only pending requests can be cancelled");
    }

    const isOwner = request.requesterUserId === actor.userId;
    const isAdmin = actor.role === "SUPER_ADMIN" || actor.role === "HR_ADMIN";
    if (!isOwner && !isAdmin) {
      throw new ApiError(403, "You cannot cancel this request");
    }

    await tx.approvalStep.updateMany({
      where: { requestId, status: { in: ["PENDING", "WAITING"] } },
      data: { status: "SKIPPED" }
    });
    await tx.approvalRequest.update({
      where: { id: requestId },
      data: { status: "CANCELLED", decidedAt: new Date() }
    });
    await getHandler(request.type).onCancelled(tx, request.entityId);
  });
};
