import type { Request, Response } from "express";
import { z } from "zod";

import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { notifyUsers } from "../services/notification.service.js";
import {
  calculateDraft,
  lopDeductionFor,
  netFor,
  totalsOf
} from "../services/payroll.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import { getRequiredParam } from "../utils/requestParams.js";

const auditCtx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const employeeSelect = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  department: true,
  designation: true,
  status: true,
  bankAccountNo: true,
  bankIfsc: true
} satisfies Prisma.EmployeeSelect;

/* --------------------------------- list ---------------------------------- */

export const listRuns = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const runs = await prisma.payrollRun.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: [{ year: "desc" }, { month: "desc" }],
    include: { _count: { select: { items: true } } }
  });

  res.json({
    success: true,
    data: runs.map(({ _count, ...run }) => ({ ...run, employees: _count.items }))
  });
});

/* -------------------------------- create --------------------------------- */

const createBody = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2100)
});

export const createRun = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { month, year } = createBody.parse(req.body);

  const now = new Date();
  if (year * 12 + month > now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) {
    throw new ApiError(400, "Payroll cannot be run for a future month");
  }

  const existing = await prisma.payrollRun.findUnique({
    where: { tenantId_month_year: { tenantId: auth.tenantId, month, year } }
  });
  if (existing) {
    throw new ApiError(
      409,
      `A ${existing.status.toLowerCase()} payroll run already exists for ${MONTHS[month - 1]} ${year}`
    );
  }

  const draft = await calculateDraft(auth.tenantId, month, year);
  if (draft.items.length === 0) {
    throw new ApiError(
      400,
      draft.skipped.length > 0
        ? "Every eligible employee already has a payslip for this month"
        : "No eligible employees for this month"
    );
  }

  const totals = totalsOf(draft.items);

  const run = await prisma.payrollRun.create({
    data: {
      tenantId: auth.tenantId,
      month,
      year,
      workingDays: draft.workingDays,
      createdById: auth.userId,
      ...totals,
      items: { create: draft.items }
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "PAYROLL_RUN_CREATE",
    entityType: "PayrollRun",
    entityId: run.id,
    metadata: { month, year, employees: draft.items.length, skipped: draft.skipped.length },
    ...auditCtx(req)
  });

  res.status(201).json({
    success: true,
    data: { ...run, skipped: draft.skipped }
  });
});

/* --------------------------------- detail -------------------------------- */

const loadRun = async (tenantId: string, id: string) => {
  const run = await prisma.payrollRun.findFirst({
    where: { id, tenantId },
    include: {
      items: {
        include: { employee: { select: employeeSelect } },
        orderBy: { employee: { employeeCode: "asc" } }
      }
    }
  });
  if (!run) throw new ApiError(404, "Payroll run not found");
  return run;
};

export const getRun = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const run = await loadRun(auth.tenantId, getRequiredParam(req, "id"));

  res.json({
    success: true,
    data: {
      ...run,
      items: run.items.map((item) => ({
        ...item,
        // Never ship raw bank details to the browser; show last 4 only.
        employee: {
          ...item.employee,
          bankAccountNo: undefined,
          bankLast4: item.employee.bankAccountNo?.slice(-4) ?? null
        }
      }))
    }
  });
});

/* ------------------------------- edit item ------------------------------- */

const itemBody = z.object({
  lopDays: z.number().min(0).max(31).multipleOf(0.5).optional(),
  adjustment: z.number().min(-1_000_000).max(1_000_000).optional(),
  adjustmentNote: z.string().trim().max(120).optional()
});

export const updateItem = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const runId = getRequiredParam(req, "id");
  const itemId = getRequiredParam(req, "itemId");
  const body = itemBody.parse(req.body);

  const updated = await prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.findFirst({
      where: { id: runId, tenantId: auth.tenantId }
    });
    if (!run) throw new ApiError(404, "Payroll run not found");
    if (run.status !== "DRAFT") {
      throw new ApiError(409, "A finalised payroll run cannot be edited");
    }

    const item = await tx.payrollItem.findFirst({ where: { id: itemId, runId } });
    if (!item) throw new ApiError(404, "Payroll item not found");

    const lopDays =
      body.lopDays !== undefined ? new Prisma.Decimal(body.lopDays) : item.lopDays;
    if (lopDays.gt(run.workingDays)) {
      throw new ApiError(400, `Loss of pay cannot exceed ${run.workingDays} working days`);
    }
    const adjustment =
      body.adjustment !== undefined
        ? new Prisma.Decimal(body.adjustment)
        : item.adjustment;

    const lopDeduction = lopDeductionFor(item.grossSalary, run.workingDays, lopDays);
    const net = netFor(item.grossSalary, item.fixedDeductions, lopDeduction, adjustment);

    const saved = await tx.payrollItem.update({
      where: { id: itemId },
      data: {
        lopDays,
        lopDeduction,
        adjustment,
        netSalary: net,
        ...(body.adjustmentNote !== undefined
          ? { adjustmentNote: body.adjustmentNote || null }
          : {})
      }
    });

    const all = await tx.payrollItem.findMany({ where: { runId } });
    await tx.payrollRun.update({ where: { id: runId }, data: totalsOf(all) });

    return saved;
  });

  res.json({ success: true, data: updated });
});

/* --------------------------------- delete -------------------------------- */

export const deleteRun = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const removed = await prisma.payrollRun.deleteMany({
    where: { id, tenantId: auth.tenantId, status: "DRAFT" }
  });
  if (removed.count === 0) {
    throw new ApiError(409, "Only a draft payroll run can be discarded");
  }

  res.json({ success: true, message: "Draft discarded" });
});

/* -------------------------------- finalize ------------------------------- */

export const finalizeRun = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const run = await loadRun(auth.tenantId, id);
  if (run.status !== "DRAFT") throw new ApiError(409, "This run is already finalised");

  const negative = run.items.filter((item) => item.netSalary.isNegative());
  if (negative.length > 0) {
    throw new ApiError(
      400,
      `Net pay is negative for ${negative
        .map((item) => item.employee.employeeCode)
        .join(", ")}. Adjust loss of pay or the adjustment first.`
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    // Guarded flip: two simultaneous finalise clicks cannot both succeed.
    const flipped = await tx.payrollRun.updateMany({
      where: { id, tenantId: auth.tenantId, status: "DRAFT" },
      data: { status: "FINALIZED", finalizedAt: new Date() }
    });
    if (flipped.count === 0) throw new ApiError(409, "This run is already finalised");

    const existing = await tx.payslip.findMany({
      where: {
        month: run.month,
        year: run.year,
        employeeId: { in: run.items.map((item) => item.employeeId) }
      },
      select: { employeeId: true }
    });
    const taken = new Set(existing.map((row) => row.employeeId));

    let created = 0;
    const paidUserIds: string[] = [];

    for (const item of run.items) {
      if (taken.has(item.employeeId)) continue;

      const bonus = item.adjustment.isPositive() ? item.adjustment : new Prisma.Decimal(0);
      const penalty = item.adjustment.isNegative() ? item.adjustment.abs() : new Prisma.Decimal(0);

      const allowances = item.allowances.add(bonus);
      const deductions = item.fixedDeductions.add(item.lopDeduction).add(penalty);
      const gross = item.basicSalary.add(item.hra).add(allowances);

      const payslip = await tx.payslip.create({
        data: {
          employeeId: item.employeeId,
          month: run.month,
          year: run.year,
          basicSalary: item.basicSalary,
          hra: item.hra,
          allowances,
          deductions,
          grossSalary: gross,
          netSalary: gross.sub(deductions)
        }
      });

      await tx.payrollItem.update({
        where: { id: item.id },
        data: { payslipId: payslip.id }
      });
      created += 1;
    }

    const users = await tx.employee.findMany({
      where: { id: { in: run.items.map((item) => item.employeeId) }, userId: { not: null } },
      select: { userId: true }
    });
    users.forEach((u) => u.userId && paidUserIds.push(u.userId));

    return { created, skipped: taken.size, paidUserIds };
  });

  await notifyUsers(result.paidUserIds, {
    tenantId: auth.tenantId,
    title: `Payslip for ${MONTHS[run.month - 1]} ${run.year} is ready`,
    body: "Your salary has been processed.",
    link: "/payslips",
    kind: "SUCCESS"
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "PAYROLL_RUN_FINALIZE",
    entityType: "PayrollRun",
    entityId: id,
    metadata: {
      month: run.month,
      year: run.year,
      payslipsCreated: result.created,
      skipped: result.skipped,
      totalNet: Number(run.totalNet)
    },
    ...auditCtx(req)
  });

  res.json({
    success: true,
    message: `Payroll finalised: ${result.created} payslip(s) created`,
    data: { created: result.created, skipped: result.skipped }
  });
});

/* ---------------------------------- export ------------------------------- */

const csvCell = (value: string | number | null | undefined) => {
  let text = String(value ?? "");
  // Neutralise spreadsheet formula injection from user-controlled text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const exportRun = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const run = await loadRun(auth.tenantId, getRequiredParam(req, "id"));

  const header = [
    "Employee Code", "Name", "Department", "Working Days", "LOP Days",
    "Gross", "Fixed Deductions", "LOP Deduction", "Adjustment", "Net Pay",
    "Bank Account (last 4)", "IFSC"
  ];

  const rows = run.items.map((item) =>
    [
      item.employee.employeeCode,
      `${item.employee.firstName} ${item.employee.lastName}`,
      item.employee.department,
      run.workingDays,
      Number(item.lopDays),
      Number(item.grossSalary),
      Number(item.fixedDeductions),
      Number(item.lopDeduction),
      Number(item.adjustment),
      Number(item.netSalary),
      item.employee.bankAccountNo?.slice(-4) ?? "",
      item.employee.bankIfsc ?? ""
    ]
      .map(csvCell)
      .join(",")
  );

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="payroll-${run.year}-${String(run.month).padStart(2, "0")}.csv"`
  );
  res.send([header.join(","), ...rows].join("\n"));
});
