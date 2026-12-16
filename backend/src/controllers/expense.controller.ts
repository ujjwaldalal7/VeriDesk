import type { Request, Response } from "express";
import { z } from "zod";

import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { notifyStepApprovers, submitApproval } from "../services/approval.service.js";
import { uploadImageToCloudinary } from "../services/cloudinary.service.js";
import { buildAppUrl, sendMail } from "../services/mail.service.js";
import "../services/expense.service.js";
import { notifyUsers } from "../services/notification.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import {
  requireMyEmployee,
  visibleEmployeeIds
} from "../utils/currentEmployee.js";
import { parseDateOnly, startOfMonthUtc, toDateOnly } from "../utils/dates.js";
import { getRequiredParam } from "../utils/requestParams.js";

const auditCtx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

const CATEGORIES = [
  "TRAVEL",
  "FOOD",
  "ACCOMMODATION",
  "EQUIPMENT",
  "TRAINING",
  "INTERNET",
  "OTHER"
] as const;

const money = (value: Prisma.Decimal | number) =>
  Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

/* -------------------------------- submit -------------------------------- */

const createBody = z.object({
  title: z.string().trim().min(3).max(120),
  category: z.enum(CATEGORIES),
  amount: z.number().positive().max(1_000_000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  description: z.string().trim().max(500).optional()
});

export const createExpense = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = createBody.parse(req.body);
  const employee = await requireMyEmployee(auth);

  if (employee.status !== "ACTIVE") {
    throw new ApiError(400, "Only active employees can claim expenses");
  }

  const expenseDate = parseDateOnly(body.expenseDate);
  if (expenseDate.getTime() > Date.now()) {
    throw new ApiError(400, "The expense date cannot be in the future");
  }
  if (expenseDate.getTime() < Date.now() - 90 * 24 * 3600 * 1000) {
    throw new ApiError(400, "Expenses older than 90 days cannot be claimed");
  }

  const amount = Math.round(body.amount * 100) / 100;
  const name = `${employee.firstName} ${employee.lastName}`;

  const { claim, firstRole } = await prisma.$transaction(async (tx) => {
    const created = await tx.expenseClaim.create({
      data: {
        tenantId: auth.tenantId,
        employeeId: employee.id,
        title: body.title,
        category: body.category,
        amount: new Prisma.Decimal(amount),
        expenseDate,
        description: body.description || null
      }
    });

    const submitted = await submitApproval(tx, {
      tenantId: auth.tenantId,
      type: "EXPENSE",
      entityType: "ExpenseClaim",
      entityId: created.id,
      requester: { employeeId: employee.id, userId: auth.userId, name },
      summary: `${name} · ${body.title} · INR ${money(amount)}`,
      payload: {
        category: body.category,
        amount,
        expenseDate: toDateOnly(expenseDate)
      },
      amount
    });

    return { claim: created, firstRole: submitted.firstRole };
  });

  await notifyStepApprovers(
    auth.tenantId,
    firstRole,
    employee.id,
    name,
    "New expense claim to review"
  );

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "EXPENSE_SUBMIT",
    entityType: "ExpenseClaim",
    entityId: claim.id,
    metadata: { amount, category: body.category },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: claim });
});

/* -------------------------------- receipt -------------------------------- */

export const uploadReceipt = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  if (!req.file) throw new ApiError(400, "Choose a receipt image to upload");

  const employee = await requireMyEmployee(auth);
  const claim = await prisma.expenseClaim.findFirst({
    where: { id, tenantId: auth.tenantId, employeeId: employee.id }
  });
  if (!claim) throw new ApiError(404, "Expense claim not found");
  if (claim.status !== "PENDING") {
    throw new ApiError(409, "A receipt can only be added while the claim is pending");
  }

  let url: string;
  try {
    url = await uploadImageToCloudinary(
      req.file.buffer,
      `${auth.tenantId}-${claim.id}`,
      "veristaff/receipts"
    );
  } catch (error) {
    console.error("[expense] receipt upload failed:", error);
    throw new ApiError(502, "Receipt upload failed. Your claim was kept; try again.");
  }

  const updated = await prisma.expenseClaim.update({
    where: { id },
    data: { receiptUrl: url }
  });

  res.json({ success: true, data: updated });
});

/* --------------------------------- list ---------------------------------- */

const listQuery = z.object({
  scope: z.enum(["mine", "team", "all"]).default("mine"),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED", "PAID"]).optional()
});

export const listExpenses = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = listQuery.parse(req.query);

  const isAdmin = auth.role === "SUPER_ADMIN" || auth.role === "HR_ADMIN";
  let employeeFilter: Prisma.ExpenseClaimWhereInput = {};

  if (query.scope === "all") {
    if (!isAdmin) throw new ApiError(403, "Only HR can see every claim");
  } else if (query.scope === "team") {
    if (auth.role === "EMPLOYEE") throw new ApiError(403, "Team view is for managers");
    const ids = await visibleEmployeeIds(auth);
    employeeFilter = ids ? { employeeId: { in: ids } } : {};
  } else {
    const mine = await requireMyEmployee(auth);
    employeeFilter = { employeeId: mine.id };
  }

  const where: Prisma.ExpenseClaimWhereInput = {
    tenantId: auth.tenantId,
    ...employeeFilter,
    ...(query.status ? { status: query.status } : {})
  };

  const claims = await prisma.expenseClaim.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          department: true
        }
      }
    }
  });

  const approvals = await prisma.approvalRequest.findMany({
    where: {
      tenantId: auth.tenantId,
      entityType: "ExpenseClaim",
      entityId: { in: claims.map((claim) => claim.id) }
    },
    include: {
      steps: {
        orderBy: { order: "asc" },
        include: { actedBy: { select: { email: true } } }
      }
    }
  });
  const approvalByClaim = new Map(approvals.map((a) => [a.entityId, a]));

  const monthStart = startOfMonthUtc(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth() + 1
  );
  const base: Prisma.ExpenseClaimWhereInput = {
    tenantId: auth.tenantId,
    ...employeeFilter
  };
  const [pending, unpaid, paidThisMonth] = await Promise.all([
    prisma.expenseClaim.aggregate({
      where: { ...base, status: "PENDING" },
      _sum: { amount: true },
      _count: true
    }),
    prisma.expenseClaim.aggregate({
      where: { ...base, status: "APPROVED" },
      _sum: { amount: true },
      _count: true
    }),
    prisma.expenseClaim.aggregate({
      where: { ...base, status: "PAID", paidAt: { gte: monthStart } },
      _sum: { amount: true },
      _count: true
    })
  ]);

  res.json({
    success: true,
    data: {
      claims: claims.map((claim) => {
        const approval = approvalByClaim.get(claim.id);
        return {
          ...claim,
          approval: approval
            ? { id: approval.id, status: approval.status, steps: approval.steps }
            : null,
          canCancel:
            claim.status === "PENDING" &&
            Boolean(approval) &&
            (approval?.requesterUserId === auth.userId || isAdmin)
        };
      }),
      summary: {
        pending: { count: pending._count, amount: Number(pending._sum.amount ?? 0) },
        awaitingPayout: { count: unpaid._count, amount: Number(unpaid._sum.amount ?? 0) },
        paidThisMonth: {
          count: paidThisMonth._count,
          amount: Number(paidThisMonth._sum.amount ?? 0)
        }
      }
    }
  });
});

/* ---------------------------------- pay ---------------------------------- */

const payBody = z.object({
  reference: z.string().trim().max(80).optional()
});

export const payExpense = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = payBody.parse(req.body ?? {});

  const claim = await prisma.expenseClaim.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: {
      employee: {
        select: { id: true, userId: true, email: true, firstName: true }
      }
    }
  });
  if (!claim) throw new ApiError(404, "Expense claim not found");

  // Guarded update so a double click cannot pay the same claim twice.
  const paid = await prisma.expenseClaim.updateMany({
    where: { id, status: "APPROVED" },
    data: {
      status: "PAID",
      paidAt: new Date(),
      paidById: auth.userId,
      paidReference: body.reference || null
    }
  });
  if (paid.count === 0) {
    throw new ApiError(409, "Only an approved claim can be marked as paid");
  }

  if (claim.employee.userId) {
    await notifyUsers([claim.employee.userId], {
      tenantId: auth.tenantId,
      title: "Expense reimbursed",
      body: `${claim.title} - INR ${money(claim.amount)}`,
      link: "/expenses",
      kind: "SUCCESS"
    });
  }

  if (claim.employee.email) {
    await sendMail({
      tenantId: auth.tenantId,
      to: claim.employee.email,
      kind: "EXPENSE_PAID",
      subject: "Your expense has been reimbursed",
      content: {
        heading: "Expense reimbursed",
        paragraphs: [
          `Hi ${claim.employee.firstName},`,
          `Your claim "${claim.title}" for INR ${money(claim.amount)} has been paid.`,
          ...(body.reference ? [`Payment reference: ${body.reference}`] : [])
        ],
        ctaLabel: "View my expenses",
        ctaUrl: buildAppUrl("/expenses")
      }
    });
  }

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "EXPENSE_PAY",
    entityType: "ExpenseClaim",
    entityId: id,
    metadata: { amount: Number(claim.amount), reference: body.reference ?? null },
    ...auditCtx(req)
  });

  res.json({ success: true, message: "Marked as paid" });
});
