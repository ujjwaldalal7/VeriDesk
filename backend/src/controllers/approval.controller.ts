import type { Request, Response } from "express";
import { z } from "zod";

import type { ApprovalStatus, Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  APPROVAL_LABELS,
  DEFAULT_POLICIES,
  cancelApproval,
  canActOnStep,
  decideApproval,
  getPolicySteps
} from "../services/approval.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import { getRequiredParam } from "../utils/requestParams.js";

const typeSchema = z.enum(["LEAVE", "ATTENDANCE_REGULARIZATION", "EXPENSE"]);

const listQuery = z.object({
  scope: z.enum(["inbox", "mine", "team", "all"]).default("inbox"),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional()
});

const include = {
  requesterEmployee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      department: true
    }
  },
  steps: {
    orderBy: { order: "asc" as const },
    include: { actedBy: { select: { id: true, email: true, role: true } } }
  }
} satisfies Prisma.ApprovalRequestInclude;

export const listApprovals = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = listQuery.parse(req.query);

  const where: Prisma.ApprovalRequestWhereInput = { tenantId: auth.tenantId };
  if (query.status) where.status = query.status as ApprovalStatus;

  if (query.scope === "mine") {
    where.requesterUserId = auth.userId;
  } else if (query.scope === "team") {
    if (auth.role !== "MANAGER" && auth.role !== "SUPER_ADMIN" && auth.role !== "HR_ADMIN") {
      throw new ApiError(403, "Not allowed");
    }
    if (auth.role === "MANAGER") {
      where.requesterEmployee = {
        managerAssignments: { some: { managerId: auth.userId } }
      };
    }
  } else if (query.scope === "all") {
    if (auth.role !== "SUPER_ADMIN" && auth.role !== "HR_ADMIN") {
      throw new ApiError(403, "Not allowed");
    }
  } else {
    // inbox: pending requests that are waiting on this user
    if (auth.role === "EMPLOYEE") return res.json({ success: true, data: [] });

    where.status = "PENDING";
    where.NOT = { requesterUserId: auth.userId };

    if (auth.role === "MANAGER") {
      where.requesterEmployee = {
        managerAssignments: { some: { managerId: auth.userId } }
      };
      where.steps = { some: { status: "PENDING", approverRole: "MANAGER" } };
    } else if (auth.role === "HR_ADMIN") {
      where.steps = { some: { status: "PENDING", approverRole: "HR_ADMIN" } };
    }
    // SUPER_ADMIN sees every pending request
  }

  const requests = await prisma.approvalRequest.findMany({
    where,
    include,
    orderBy: { createdAt: "desc" },
    take: 100
  });

  const data = await Promise.all(
    requests.map(async (request) => {
      const pending = request.steps.find((s) => s.status === "PENDING");
      const canAct =
        request.status === "PENDING" && pending
          ? await canActOnStep(auth, request, pending.approverRole)
          : false;

      return {
        ...request,
        typeLabel: APPROVAL_LABELS[request.type],
        canAct,
        canCancel:
          request.status === "PENDING" &&
          (request.requesterUserId === auth.userId ||
            auth.role === "SUPER_ADMIN" ||
            auth.role === "HR_ADMIN")
      };
    })
  );

  res.json({ success: true, data });
});

export const decide = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = z
    .object({
      decision: z.enum(["APPROVED", "REJECTED"]),
      comment: z.string().trim().max(500).optional()
    })
    .parse(req.body);

  const result = await decideApproval(id, auth, body.decision, body.comment);

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "APPROVAL_DECIDE",
    entityType: "ApprovalRequest",
    entityId: id,
    metadata: { decision: body.decision, outcome: result.status },
    ipAddress: req.ip,
    userAgent: req.get("user-agent") ?? undefined
  });

  res.json({ success: true, data: result });
});

export const cancel = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  await cancelApproval(id, auth);

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "APPROVAL_CANCEL",
    entityType: "ApprovalRequest",
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.get("user-agent") ?? undefined
  });

  res.json({ success: true, message: "Request cancelled" });
});

export const getPolicies = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const data = await Promise.all(
    (Object.keys(DEFAULT_POLICIES) as Array<keyof typeof DEFAULT_POLICIES>).map(
      async (type) => ({
        type,
        label: APPROVAL_LABELS[type],
        steps: await getPolicySteps(auth.tenantId, type)
      })
    )
  );

  res.json({ success: true, data });
});

const policyBody = z.object({
  steps: z
    .array(
      z.object({
        role: z.enum(["MANAGER", "HR_ADMIN", "SUPER_ADMIN"]),
        minDays: z.number().int().min(1).max(60).optional(),
        minAmount: z.number().int().min(1).max(10_000_000).optional()
      })
    )
    .min(1)
    .max(4)
});

export const updatePolicy = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const type = typeSchema.parse(getRequiredParam(req, "type"));
  const body = policyBody.parse(req.body);

  await prisma.approvalPolicy.upsert({
    where: { tenantId_type: { tenantId: auth.tenantId, type } },
    update: { steps: body.steps },
    create: { tenantId: auth.tenantId, type, steps: body.steps }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "APPROVAL_POLICY_UPDATE",
    entityType: "ApprovalPolicy",
    entityId: type,
    metadata: { steps: body.steps },
    ipAddress: req.ip,
    userAgent: req.get("user-agent") ?? undefined
  });

  res.json({ success: true, data: { type, steps: body.steps } });
});

export const approvalCounts = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  if (auth.role === "EMPLOYEE") return res.json({ success: true, data: { inbox: 0 } });

  const where: Prisma.ApprovalRequestWhereInput = {
    tenantId: auth.tenantId,
    status: "PENDING",
    NOT: { requesterUserId: auth.userId }
  };

  if (auth.role === "MANAGER") {
    where.requesterEmployee = {
      managerAssignments: { some: { managerId: auth.userId } }
    };
    where.steps = { some: { status: "PENDING", approverRole: "MANAGER" } };
  } else if (auth.role === "HR_ADMIN") {
    where.steps = { some: { status: "PENDING", approverRole: "HR_ADMIN" } };
  }

  res.json({
    success: true,
    data: { inbox: await prisma.approvalRequest.count({ where }) }
  });
});
