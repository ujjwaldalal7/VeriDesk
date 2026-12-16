import type { Request, Response } from "express";
import { z } from "zod";

import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  notifyStepApprovers,
  submitApproval
} from "../services/approval.service.js";
import {
  buildMonthView,
  computeDayStatus,
  minutesBetween,
  todayUtc,
  type DayStatus
} from "../services/attendance.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import {
  requireMyEmployee,
  visibleEmployeeIds
} from "../utils/currentEmployee.js";
import { parseDateOnly, toDateOnly } from "../utils/dates.js";
import { ensureEmployeeAccess } from "../utils/employeeAccess.js";
import { getRequiredParam } from "../utils/requestParams.js";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM");

const parseMonth = (value: string): [number, number] => {
  const [y, m] = value.split("-").map(Number) as [number, number];
  if (m < 1 || m > 12) throw new ApiError(400, "Invalid month");
  return [y, m];
};

const currentMonth = () => {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * The client sends its local calendar date. Accept it only when it is within
 * a day of the server's date so time zones work but dates cannot be forged.
 */
const resolveClientDate = (value: string) => {
  const date = parseDateOnly(value);
  const diff = Math.abs(date.getTime() - todayUtc().getTime()) / 86_400_000;
  if (Number.isNaN(diff) || diff > 1) {
    throw new ApiError(400, "Your device date does not match the server date");
  }
  return date;
};

/* ------------------------------ check in / out ---------------------------- */

export const checkIn = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { date: dateValue } = z.object({ date: dateString }).parse(req.body);
  const employee = await requireMyEmployee(auth);

  if (employee.status !== "ACTIVE") {
    throw new ApiError(400, "Only active employees can mark attendance");
  }

  const date = resolveClientDate(dateValue);

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date } }
  });
  if (existing?.checkIn) throw new ApiError(409, "You have already checked in today");

  const record = await prisma.attendanceRecord.create({
    data: {
      tenantId: auth.tenantId,
      employeeId: employee.id,
      date,
      checkIn: new Date()
    }
  });

  res.status(201).json({ success: true, data: record });
});

export const checkOut = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { date: dateValue } = z.object({ date: dateString }).parse(req.body);
  const employee = await requireMyEmployee(auth);
  const date = resolveClientDate(dateValue);

  const record = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date } }
  });
  if (!record?.checkIn) throw new ApiError(400, "You have not checked in today");
  if (record.checkOut) throw new ApiError(409, "You have already checked out today");

  const now = new Date();
  const updated = await prisma.attendanceRecord.update({
    where: { id: record.id },
    data: { checkOut: now, workedMinutes: minutesBetween(record.checkIn, now) }
  });

  res.json({ success: true, data: updated });
});

/* --------------------------------- views --------------------------------- */

const monthQuery = z.object({
  month: monthString.default(currentMonth()),
  today: dateString.optional()
});

export const myAttendance = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = monthQuery.parse(req.query);
  const employee = await requireMyEmployee(auth);
  const [year, month] = parseMonth(query.month);

  const view = await buildMonthView(
    employee,
    year,
    month,
    query.today ? resolveClientDate(query.today) : undefined
  );

  res.json({ success: true, data: view });
});

export const employeeAttendance = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const employeeId = getRequiredParam(req, "employeeId");
  const query = monthQuery.parse(req.query);

  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new ApiError(404, "Employee not found");
  await ensureEmployeeAccess(employee, auth);

  const [year, month] = parseMonth(query.month);
  res.json({ success: true, data: await buildMonthView(employee, year, month) });
});

/** Who is in / out / on leave on a given day, for managers and HR. */
export const teamBoard = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = z.object({ date: dateString.optional() }).parse(req.query);
  const date = query.date ? parseDateOnly(query.date) : todayUtc();

  const where: Prisma.EmployeeWhereInput = {
    tenantId: auth.tenantId,
    status: "ACTIVE",
    joiningDate: { lte: date }
  };
  const ids = await visibleEmployeeIds(auth);
  if (ids) where.id = { in: ids };

  const [employees, records, leaves, holiday] = await Promise.all([
    prisma.employee.findMany({
      where,
      orderBy: { firstName: "asc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        department: true,
        joiningDate: true
      }
    }),
    prisma.attendanceRecord.findMany({ where: { tenantId: auth.tenantId, date } }),
    prisma.leaveRequest.findMany({
      where: {
        tenantId: auth.tenantId,
        status: "APPROVED",
        startDate: { lte: date },
        endDate: { gte: date }
      },
      select: { employeeId: true }
    }),
    prisma.holiday.findUnique({
      where: { tenantId_date: { tenantId: auth.tenantId, date } }
    })
  ]);

  const recordBy = new Map(records.map((r) => [r.employeeId, r]));
  const onLeave = new Set(leaves.map((l) => l.employeeId));
  const today = todayUtc();

  const rows = employees.map((e) => {
    const record = recordBy.get(e.id);
    const status: DayStatus = computeDayStatus({
      date,
      today,
      joiningDate: e.joiningDate,
      record,
      onLeave: onLeave.has(e.id),
      holiday: holiday?.name
    });
    return {
      employeeId: e.id,
      name: `${e.firstName} ${e.lastName}`,
      employeeCode: e.employeeCode,
      department: e.department,
      status,
      checkIn: record?.checkIn?.toISOString() ?? null,
      checkOut: record?.checkOut?.toISOString() ?? null,
      workedMinutes: record?.workedMinutes ?? null
    };
  });

  res.json({
    success: true,
    data: {
      date: toDateOnly(date),
      holiday: holiday?.name ?? null,
      rows,
      totals: {
        total: rows.length,
        present: rows.filter((r) => ["PRESENT", "HALF_DAY", "CHECKED_IN", "INCOMPLETE"].includes(r.status)).length,
        onLeave: rows.filter((r) => r.status === "ON_LEAVE").length,
        notIn: rows.filter((r) => ["NOT_MARKED", "ABSENT"].includes(r.status)).length
      }
    }
  });
});

/** Month summary per employee (HR report). */
export const monthlyReport = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = z.object({ month: monthString.default(currentMonth()) }).parse(req.query);
  const [year, month] = parseMonth(query.month);

  const where: Prisma.EmployeeWhereInput = { tenantId: auth.tenantId, status: "ACTIVE" };
  const ids = await visibleEmployeeIds(auth);
  if (ids) where.id = { in: ids };

  const employees = await prisma.employee.findMany({
    where,
    orderBy: { firstName: "asc" },
    select: { id: true, tenantId: true, joiningDate: true, firstName: true, lastName: true, employeeCode: true, department: true }
  });

  const rows = await Promise.all(
    employees.map(async (e) => {
      const view = await buildMonthView(e, year, month);
      return {
        employeeCode: e.employeeCode,
        name: `${e.firstName} ${e.lastName}`,
        department: e.department,
        ...view.summary,
        workedHours: Math.round((view.summary.workedMinutes / 60) * 10) / 10
      };
    })
  );

  res.json({ success: true, data: { month: query.month, rows } });
});

/* ----------------------------- regularisation ---------------------------- */

const regBody = z.object({
  date: dateString,
  checkIn: z.string().datetime(),
  checkOut: z.string().datetime(),
  reason: z.string().trim().min(5).max(300)
});

export const requestRegularization = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = regBody.parse(req.body);
  const employee = await requireMyEmployee(auth);

  const date = parseDateOnly(body.date);
  const checkIn = new Date(body.checkIn);
  const checkOut = new Date(body.checkOut);

  if (checkOut <= checkIn) throw new ApiError(400, "Check-out must be after check-in");
  if (date > todayUtc()) throw new ApiError(400, "You cannot regularise a future date");
  const age = (todayUtc().getTime() - date.getTime()) / 86_400_000;
  if (age > 31) throw new ApiError(400, "Only the last 31 days can be regularised");

  const pending = await prisma.regularizationRequest.findFirst({
    where: { employeeId: employee.id, date, status: "PENDING" }
  });
  if (pending) throw new ApiError(409, "A regularisation request for this date is already pending");

  const name = `${employee.firstName} ${employee.lastName}`;
  const minutes = minutesBetween(checkIn, checkOut);

  const { created, firstRole } = await prisma.$transaction(async (tx) => {
    const created = await tx.regularizationRequest.create({
      data: {
        tenantId: auth.tenantId,
        employeeId: employee.id,
        date,
        requestedCheckIn: checkIn,
        requestedCheckOut: checkOut,
        reason: body.reason
      }
    });

    const submitted = await submitApproval(tx, {
      tenantId: auth.tenantId,
      type: "ATTENDANCE_REGULARIZATION",
      entityType: "RegularizationRequest",
      entityId: created.id,
      requester: { employeeId: employee.id, userId: auth.userId, name },
      summary: `${name} · ${body.date} · ${Math.floor(minutes / 60)}h ${minutes % 60}m worked`,
      payload: { date: body.date, minutes, reason: body.reason }
    });

    return { created, firstRole: submitted.firstRole };
  });

  await notifyStepApprovers(
    auth.tenantId,
    firstRole,
    employee.id,
    name,
    "Attendance regularisation to review"
  );

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "APPROVAL_SUBMIT",
    entityType: "RegularizationRequest",
    entityId: created.id,
    metadata: { date: body.date },
    ipAddress: req.ip,
    userAgent: req.get("user-agent") ?? undefined
  });

  res.status(201).json({ success: true, data: created });
});

export const listRegularizations = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const { scope } = z
    .object({ scope: z.enum(["mine", "team"]).default("mine") })
    .parse(req.query);

  const where: Prisma.RegularizationRequestWhereInput = { tenantId: auth.tenantId };
  if (scope === "mine") {
    where.employeeId = (await requireMyEmployee(auth)).id;
  } else {
    if (auth.role === "EMPLOYEE") throw new ApiError(403, "Not allowed");
    const ids = await visibleEmployeeIds(auth);
    if (ids) where.employeeId = { in: ids };
  }

  const rows = await prisma.regularizationRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      employee: { select: { firstName: true, lastName: true, employeeCode: true } }
    }
  });

  const approvals = await prisma.approvalRequest.findMany({
    where: { entityType: "RegularizationRequest", entityId: { in: rows.map((r) => r.id) } },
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
    data: rows.map((r) => ({
      ...r,
      date: toDateOnly(r.date),
      approval: byEntity.get(r.id) ?? null
    }))
  });
});
