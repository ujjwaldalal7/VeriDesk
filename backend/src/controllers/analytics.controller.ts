import type { Request, Response } from "express";

import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import type { AuthRequest } from "../types/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { visibleEmployeeIds } from "../utils/currentEmployee.js";
import { endOfMonthUtc, toDateOnly } from "../utils/dates.js";

const monthKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** The date an employee stopped being part of headcount (null = still here). */
const leftOn = (e: {
  status: string;
  lastWorkingDay: Date | null;
  resignationDate: Date | null;
  updatedAt: Date;
}) => {
  if (e.status !== "RESIGNED" && e.status !== "OFFBOARDED") return null;
  return e.lastWorkingDay ?? e.resignationDate ?? e.updatedAt;
};

export const analyticsOverview = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const isAdmin = auth.role === "SUPER_ADMIN" || auth.role === "HR_ADMIN";

  const scope = await visibleEmployeeIds(auth);
  const employeeWhere: Prisma.EmployeeWhereInput = { tenantId: auth.tenantId };
  if (scope) employeeWhere.id = { in: scope };

  const now = new Date();
  const todayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

  const employees = await prisma.employee.findMany({
    where: { ...employeeWhere, status: { not: "INVITED" } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      department: true,
      designation: true,
      status: true,
      joiningDate: true,
      lastWorkingDay: true,
      resignationDate: true,
      updatedAt: true
    }
  });

  /* ------------------------------- headcount ------------------------------ */
  const current = employees.filter(
    (e) => e.joiningDate <= now && (leftOn(e) === null || leftOn(e)! > now)
  );
  const active = current.filter((e) => e.status !== "ONBOARDING");

  const byDepartmentMap = new Map<string, number>();
  for (const e of current) {
    byDepartmentMap.set(e.department, (byDepartmentMap.get(e.department) ?? 0) + 1);
  }
  const byDepartment = [...byDepartmentMap.entries()]
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count);

  const trend: Array<{ month: string; headcount: number; joiners: number; leavers: number }> = [];
  for (let i = 11; i >= 0; i -= 1) {
    const ref = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = endOfMonthUtc(ref.getUTCFullYear(), ref.getUTCMonth() + 1);
    const key = monthKey(ref);

    trend.push({
      month: key,
      headcount: employees.filter((e) => {
        const left = leftOn(e);
        return e.joiningDate <= end && (left === null || left > end);
      }).length,
      joiners: employees.filter((e) => monthKey(e.joiningDate) === key).length,
      leavers: employees.filter((e) => {
        const left = leftOn(e);
        return left !== null && monthKey(left) === key;
      }).length
    });
  }

  const leaversLast12 = trend.reduce((sum, t) => sum + t.leavers, 0);
  const avgHeadcount = trend.reduce((sum, t) => sum + t.headcount, 0) / trend.length;

  /* ------------------------------ people today ----------------------------- */
  const thirtyAgo = new Date(todayDate.getTime() - 30 * 86_400_000);
  const newJoiners = current
    .filter((e) => e.joiningDate >= thirtyAgo)
    .sort((a, b) => b.joiningDate.getTime() - a.joiningDate.getTime())
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      designation: e.designation,
      joiningDate: toDateOnly(e.joiningDate)
    }));

  const upcomingJoiners = employees
    .filter((e) => e.joiningDate > now && leftOn(e) === null)
    .sort((a, b) => a.joiningDate.getTime() - b.joiningDate.getTime())
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      designation: e.designation,
      joiningDate: toDateOnly(e.joiningDate)
    }));

  const anniversaries = current
    .filter(
      (e) =>
        e.joiningDate.getUTCMonth() === now.getUTCMonth() &&
        e.joiningDate.getUTCFullYear() < now.getUTCFullYear()
    )
    .sort((a, b) => a.joiningDate.getUTCDate() - b.joiningDate.getUTCDate())
    .slice(0, 6)
    .map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      years: now.getUTCFullYear() - e.joiningDate.getUTCFullYear(),
      day: e.joiningDate.getUTCDate()
    }));

  const ids = employees.map((e) => e.id);

  const [leaveToday, leaveYear, presentToday, pendingApprovals] = await Promise.all([
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: ids },
        status: "APPROVED",
        startDate: { lte: todayDate },
        endDate: { gte: todayDate }
      },
      include: {
        leaveType: { select: { code: true } },
        employee: { select: { id: true, firstName: true, lastName: true } }
      }
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: ids },
        status: "APPROVED",
        startDate: { gte: yearStart }
      },
      include: { leaveType: { select: { code: true, name: true, color: true } } }
    }),
    prisma.attendanceRecord.count({
      where: { employeeId: { in: ids }, date: todayDate, checkIn: { not: null } }
    }),
    prisma.approvalRequest.count({
      where: { tenantId: auth.tenantId, status: "PENDING", requesterEmployeeId: { in: ids } }
    })
  ]);

  const leaveByType = new Map<string, { code: string; name: string; color: string; days: number }>();
  for (const l of leaveYear) {
    const entry = leaveByType.get(l.leaveType.code) ?? {
      code: l.leaveType.code,
      name: l.leaveType.name,
      color: l.leaveType.color,
      days: 0
    };
    entry.days += Number(l.days);
    leaveByType.set(l.leaveType.code, entry);
  }

  /* ------------------------------ HR-only blocks --------------------------- */
  let helpdesk = null;
  let recruitment = null;
  let operations = null;

  if (isAdmin) {
    const [openTickets, breached, stages, openJobs] = await Promise.all([
      prisma.ticket.count({
        where: { tenantId: auth.tenantId, status: { notIn: ["RESOLVED", "CLOSED"] } }
      }),
      prisma.ticket.count({
        where: {
          tenantId: auth.tenantId,
          status: { notIn: ["RESOLVED", "CLOSED"] },
          slaDueAt: { lt: now }
        }
      }),
      prisma.candidate.groupBy({
        by: ["stage"],
        where: { tenantId: auth.tenantId },
        _count: { _all: true }
      }),
      prisma.jobOpening.count({ where: { tenantId: auth.tenantId, status: "OPEN" } })
    ]);

    const [assetGroups, awaitingPayout, lastRun] = await Promise.all([
      prisma.asset.groupBy({
        by: ["status"],
        where: { tenantId: auth.tenantId },
        _count: { _all: true }
      }),
      prisma.expenseClaim.aggregate({
        where: { tenantId: auth.tenantId, status: "APPROVED" },
        _sum: { amount: true },
        _count: true
      }),
      prisma.payrollRun.findFirst({
        where: { tenantId: auth.tenantId, status: "FINALIZED" },
        orderBy: [{ year: "desc" }, { month: "desc" }],
        select: { month: true, year: true, totalNet: true }
      })
    ]);
    const assetCount = (status: string) =>
      assetGroups.find((g) => g.status === status)?._count._all ?? 0;

    operations = {
      assets: {
        total: assetGroups.reduce((sum, g) => sum + g._count._all, 0),
        assigned: assetCount("ASSIGNED"),
        available: assetCount("AVAILABLE"),
        inRepair: assetCount("IN_REPAIR")
      },
      expenses: {
        awaitingPayoutCount: awaitingPayout._count,
        awaitingPayoutAmount: Number(awaitingPayout._sum.amount ?? 0)
      },
      lastPayroll: lastRun
        ? { month: lastRun.month, year: lastRun.year, totalNet: Number(lastRun.totalNet) }
        : null
    };

    helpdesk = { open: openTickets, breached };
    recruitment = {
      openJobs,
      funnel: Object.fromEntries(stages.map((s) => [s.stage, s._count._all]))
    };
  }

  res.json({
    success: true,
    data: {
      scope: isAdmin ? "company" : "team",
      headcount: {
        total: current.length,
        active: active.length,
        byDepartment,
        trend,
        attritionPct:
          avgHeadcount > 0 ? Math.round((leaversLast12 / avgHeadcount) * 1000) / 10 : 0,
        leaversLast12
      },
      today: {
        present: presentToday,
        onLeave: leaveToday.map((l) => ({
          id: l.employee.id,
          name: `${l.employee.firstName} ${l.employee.lastName}`,
          code: l.leaveType.code
        })),
        newJoiners,
        upcomingJoiners,
        anniversaries
      },
      leave: {
        byType: [...leaveByType.values()].sort((a, b) => b.days - a.days),
        pendingApprovals
      },
      helpdesk,
      recruitment,
      operations
    }
  });
});
