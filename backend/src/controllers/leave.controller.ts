import type { Request, Response } from "express";
import { z } from "zod";

import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  notifyStepApprovers,
  submitApproval
} from "../services/approval.service.js";
import {
  countWorkingDays,
  ensureBalances,
  ensureLeaveDefaults
} from "../services/leave.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { lockEmployee } from "../utils/locks.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import {
  endOfMonthUtc,
  parseDateOnly,
  startOfMonthUtc,
  toDateOnly
} from "../utils/dates.js";
import {
  requireMyEmployee,
  visibleEmployeeIds
} from "../utils/currentEmployee.js";
import { ensureEmployeeAccess } from "../utils/employeeAccess.js";
import { getRequiredParam } from "../utils/requestParams.js";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const auditCtx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

/* ------------------------------ leave types ----------------------------- */

export const listLeaveTypes = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  await ensureLeaveDefaults(auth.tenantId);

  const types = await prisma.leaveType.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: { code: "asc" }
  });

  res.json({ success: true, data: types });
});

const typeBody = z.object({
  name: z.string().trim().min(2).max(60),
  code: z.string().trim().toUpperCase().min(2).max(8).regex(/^[A-Z0-9]+$/),
  annualQuota: z.number().min(0).max(365),
  isPaid: z.boolean().default(true),
  isUnlimited: z.boolean().default(false),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366F1")
});

export const createLeaveType = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = typeBody.parse(req.body);

  const exists = await prisma.leaveType.findUnique({
    where: { tenantId_code: { tenantId: auth.tenantId, code: body.code } }
  });
  if (exists) throw new ApiError(409, "A leave type with this code already exists");

  const type = await prisma.leaveType.create({
    data: { ...body, tenantId: auth.tenantId }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "LEAVE_TYPE_UPDATE",
    entityType: "LeaveType",
    entityId: type.id,
    metadata: { created: body.code },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: type });
});

export const updateLeaveType = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = typeBody
    .pick({ name: true, annualQuota: true, color: true })
    .extend({ isActive: z.boolean() })
    .partial()
    .parse(req.body);

  const type = await prisma.leaveType.findFirst({
    where: { id, tenantId: auth.tenantId }
  });
  if (!type) throw new ApiError(404, "Leave type not found");

  const updated = await prisma.leaveType.update({ where: { id }, data: body });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "LEAVE_TYPE_UPDATE",
    entityType: "LeaveType",
    entityId: id,
    metadata: body,
    ...auditCtx(req)
  });

  res.json({ success: true, data: updated });
});

/* ------------------------------- balances ------------------------------- */

const serializeBalances = (
  balances: Awaited<ReturnType<typeof ensureBalances>>
) =>
  balances.map((b) => {
    const allocated = Number(b.allocated);
    const used = Number(b.used);
    const pending = Number(b.pending);
    return {
      leaveTypeId: b.leaveTypeId,
      code: b.leaveType.code,
      name: b.leaveType.name,
      color: b.leaveType.color,
      allocated,
      used,
      pending,
      available: allocated - used - pending
    };
  });

export const myBalances = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const employee = await requireMyEmployee(auth);
  const year = new Date().getUTCFullYear();

  res.json({
    success: true,
    data: { year, balances: serializeBalances(await ensureBalances(employee, year)) }
  });
});

export const employeeBalances = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const employeeId = getRequiredParam(req, "employeeId");

  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new ApiError(404, "Employee not found");
  await ensureEmployeeAccess(employee, auth);

  const year = new Date().getUTCFullYear();
  res.json({
    success: true,
    data: { year, balances: serializeBalances(await ensureBalances(employee, year)) }
  });
});

/* -------------------------------- requests ------------------------------ */

const applyBody = z.object({
  leaveTypeId: z.string().uuid(),
  startDate: dateString,
  endDate: dateString,
  halfDay: z.boolean().default(false),
  reason: z.string().trim().max(500).optional()
});

const previewDays = async (
  tenantId: string,
  body: { startDate: string; endDate: string; halfDay: boolean }
) => {
  const start = parseDateOnly(body.startDate);
  const end = parseDateOnly(body.endDate);

  if (end < start) throw new ApiError(400, "End date cannot be before start date");
  if (start.getUTCFullYear() !== end.getUTCFullYear()) {
    throw new ApiError(400, "Leave cannot span two calendar years; please split the request");
  }

  const days = await countWorkingDays(tenantId, start, end, body.halfDay);
  return { start, end, days };
};

export const previewLeave = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = applyBody.pick({ startDate: true, endDate: true, halfDay: true }).parse(req.body);
  const { days } = await previewDays(auth.tenantId, body);
  res.json({ success: true, data: { days } });
});

export const applyLeave = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = applyBody.parse(req.body);
  const employee = await requireMyEmployee(auth);

  if (employee.status !== "ACTIVE") {
    throw new ApiError(400, "Only active employees can apply for leave");
  }

  const leaveType = await prisma.leaveType.findFirst({
    where: { id: body.leaveTypeId, tenantId: auth.tenantId, isActive: true }
  });
  if (!leaveType) throw new ApiError(404, "Leave type not found");

  const { start, end, days } = await previewDays(auth.tenantId, body);
  if (days <= 0) {
    throw new ApiError(400, "The selected dates are all weekends or holidays");
  }

  const earliest = new Date();
  earliest.setUTCDate(earliest.getUTCDate() - 30);
  if (start < earliest) {
    throw new ApiError(400, "Leave can be back-dated by at most 30 days");
  }

  const year = start.getUTCFullYear();
  if (!leaveType.isUnlimited) await ensureBalances(employee, year);

  const { leave, firstRole } = await prisma.$transaction(async (tx) => {
    // One request at a time per employee, so the overlap and balance checks
    // below cannot be passed twice by requests sent together.
    await lockEmployee(tx, employee.id);

    const overlap = await tx.leaveRequest.findFirst({
      where: {
        employeeId: employee.id,
        status: { in: ["PENDING", "APPROVED"] },
        startDate: { lte: end },
        endDate: { gte: start }
      }
    });
    if (overlap) {
      throw new ApiError(409, "You already have a leave request overlapping these dates");
    }

    if (!leaveType.isUnlimited) {
      const balance = await tx.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            year
          }
        }
      });
      const available = balance
        ? Number(balance.allocated) - Number(balance.used) - Number(balance.pending)
        : 0;

      if (days > available) {
        throw new ApiError(
          400,
          `Insufficient ${leaveType.name} balance: ${available} day(s) available, ${days} requested`
        );
      }

      await tx.leaveBalance.update({
        where: { id: balance!.id },
        data: { pending: { increment: new Prisma.Decimal(days) } }
      });
    }

    const created = await tx.leaveRequest.create({
      data: {
        tenantId: auth.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        startDate: start,
        endDate: end,
        days: new Prisma.Decimal(days),
        halfDay: body.halfDay,
        reason: body.reason
      }
    });

    const name = `${employee.firstName} ${employee.lastName}`;
    const range =
      toDateOnly(start) === toDateOnly(end)
        ? toDateOnly(start)
        : `${toDateOnly(start)} to ${toDateOnly(end)}`;

    const submitted = await submitApproval(tx, {
      tenantId: auth.tenantId,
      type: "LEAVE",
      entityType: "LeaveRequest",
      entityId: created.id,
      requester: { employeeId: employee.id, userId: auth.userId, name },
      summary: `${name} · ${leaveType.name} · ${days} day(s) · ${range}`,
      payload: {
        leaveType: leaveType.name,
        code: leaveType.code,
        days,
        startDate: toDateOnly(start),
        endDate: toDateOnly(end),
        reason: body.reason ?? null
      },
      days
    });

    return { leave: created, firstRole: submitted.firstRole };
  });

  await notifyStepApprovers(
    auth.tenantId,
    firstRole,
    employee.id,
    `${employee.firstName} ${employee.lastName}`,
    "New leave request to review"
  );

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "LEAVE_APPLY",
    entityType: "LeaveRequest",
    entityId: leave.id,
    metadata: { days, leaveType: leaveType.code },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: leave });
});

const listQuery = z.object({
  scope: z.enum(["mine", "team", "all"]).default("mine"),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional()
});

export const listLeaveRequests = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = listQuery.parse(req.query);

  const where: Prisma.LeaveRequestWhereInput = { tenantId: auth.tenantId };
  if (query.status) where.status = query.status;

  if (query.scope === "mine") {
    const employee = await requireMyEmployee(auth);
    where.employeeId = employee.id;
  } else {
    if (auth.role === "EMPLOYEE") throw new ApiError(403, "Not allowed");
    const ids = await visibleEmployeeIds(auth);
    if (ids) where.employeeId = { in: ids };
  }

  const requests = await prisma.leaveRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      leaveType: { select: { name: true, code: true, color: true } },
      employee: {
        select: { id: true, firstName: true, lastName: true, employeeCode: true, department: true }
      }
    }
  });

  const approvals = await prisma.approvalRequest.findMany({
    where: { entityType: "LeaveRequest", entityId: { in: requests.map((r) => r.id) } },
    select: {
      id: true,
      entityId: true,
      steps: {
        orderBy: { order: "asc" },
        select: { order: true, approverRole: true, status: true, comment: true, actedAt: true }
      }
    }
  });
  const byEntity = new Map(approvals.map((a) => [a.entityId, a]));

  res.json({
    success: true,
    data: requests.map((r) => ({
      ...r,
      days: Number(r.days),
      approval: byEntity.get(r.id) ?? null
    }))
  });
});

/* -------------------------------- calendar ------------------------------ */

export const leaveCalendar = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { month } = z
    .object({ month: z.string().regex(/^\d{4}-\d{2}$/) })
    .parse(req.query);

  const [year, m] = month.split("-").map(Number) as [number, number];
  const from = startOfMonthUtc(year, m);
  const to = endOfMonthUtc(year, m);

  const where: Prisma.LeaveRequestWhereInput = {
    tenantId: auth.tenantId,
    status: { in: ["APPROVED", "PENDING"] },
    startDate: { lte: to },
    endDate: { gte: from }
  };

  const ids = await visibleEmployeeIds(auth);
  if (ids) where.employeeId = { in: ids };

  const [leaves, holidays] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: { select: { code: true, color: true, name: true } },
        employee: { select: { id: true, firstName: true, lastName: true } }
      }
    }),
    prisma.holiday.findMany({
      where: { tenantId: auth.tenantId, date: { gte: from, lte: to } },
      orderBy: { date: "asc" }
    })
  ]);

  res.json({
    success: true,
    data: {
      leaves: leaves.map((l) => ({
        id: l.id,
        employeeId: l.employee.id,
        employeeName: `${l.employee.firstName} ${l.employee.lastName}`,
        type: l.leaveType.name,
        code: l.leaveType.code,
        color: l.leaveType.color,
        status: l.status,
        days: Number(l.days),
        startDate: toDateOnly(l.startDate),
        endDate: toDateOnly(l.endDate)
      })),
      holidays: holidays.map((h) => ({
        id: h.id,
        date: toDateOnly(h.date),
        name: h.name
      }))
    }
  });
});

/* -------------------------------- holidays ------------------------------ */

export const listHolidays = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { year } = z
    .object({ year: z.coerce.number().int().min(2000).max(2100).default(new Date().getUTCFullYear()) })
    .parse(req.query);

  const holidays = await prisma.holiday.findMany({
    where: {
      tenantId: auth.tenantId,
      date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) }
    },
    orderBy: { date: "asc" }
  });

  res.json({
    success: true,
    data: holidays.map((h) => ({ id: h.id, date: toDateOnly(h.date), name: h.name }))
  });
});

export const createHoliday = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = z
    .object({ date: dateString, name: z.string().trim().min(2).max(80) })
    .parse(req.body);

  const date = parseDateOnly(body.date);
  const exists = await prisma.holiday.findUnique({
    where: { tenantId_date: { tenantId: auth.tenantId, date } }
  });
  if (exists) throw new ApiError(409, "A holiday already exists on this date");

  const holiday = await prisma.holiday.create({
    data: { tenantId: auth.tenantId, date, name: body.name }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "HOLIDAY_UPDATE",
    entityType: "Holiday",
    entityId: holiday.id,
    metadata: { added: body },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: { id: holiday.id, date: body.date, name: body.name } });
});

export const deleteHoliday = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const holiday = await prisma.holiday.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!holiday) throw new ApiError(404, "Holiday not found");

  await prisma.holiday.delete({ where: { id } });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "HOLIDAY_UPDATE",
    entityType: "Holiday",
    entityId: id,
    metadata: { removed: holiday.name },
    ...auditCtx(req)
  });

  res.json({ success: true, message: "Holiday removed" });
});

/** Fixed-date national holidays only; moving festivals must be added by HR. */
const FIXED_HOLIDAYS: Array<[string, string]> = [
  ["01-01", "New Year's Day"],
  ["01-26", "Republic Day"],
  ["05-01", "Labour Day"],
  ["08-15", "Independence Day"],
  ["10-02", "Gandhi Jayanti"],
  ["12-25", "Christmas Day"]
];

export const loadHolidayPreset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { year } = z
    .object({ year: z.number().int().min(2000).max(2100) })
    .parse(req.body);

  const result = await prisma.holiday.createMany({
    data: FIXED_HOLIDAYS.map(([md, name]) => ({
      tenantId: auth.tenantId,
      date: parseDateOnly(`${year}-${md}`),
      name
    })),
    skipDuplicates: true
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "HOLIDAY_UPDATE",
    entityType: "Holiday",
    metadata: { preset: year, added: result.count },
    ...auditCtx(req)
  });

  res.json({ success: true, data: { added: result.count } });
});
