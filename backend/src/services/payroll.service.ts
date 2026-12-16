import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  addDays,
  endOfMonthUtc,
  isWeekend,
  startOfMonthUtc,
  toDateOnly
} from "../utils/dates.js";

const D = (value: number | string | Prisma.Decimal) => new Prisma.Decimal(value);
const round2 = (value: Prisma.Decimal) => value.toDecimalPlaces(2);

export interface DraftItem {
  employeeId: string;
  lopDays: Prisma.Decimal;
  lopReason: string | null;
  basicSalary: Prisma.Decimal;
  hra: Prisma.Decimal;
  allowances: Prisma.Decimal;
  fixedDeductions: Prisma.Decimal;
  lopDeduction: Prisma.Decimal;
  grossSalary: Prisma.Decimal;
  netSalary: Prisma.Decimal;
}

/** Per-day pay used for loss-of-pay: gross salary / working days in month. */
export const lopDeductionFor = (
  gross: Prisma.Decimal,
  workingDays: number,
  lopDays: Prisma.Decimal
) => (workingDays > 0 ? round2(gross.div(workingDays).mul(lopDays)) : D(0));

export const netFor = (
  gross: Prisma.Decimal,
  fixedDeductions: Prisma.Decimal,
  lopDeduction: Prisma.Decimal,
  adjustment: Prisma.Decimal
) => round2(gross.sub(fixedDeductions).sub(lopDeduction).add(adjustment));

/** All working dates (Mon-Fri, minus tenant holidays) in a month. */
export const workingDatesOfMonth = async (
  tenantId: string,
  month: number,
  year: number
) => {
  const start = startOfMonthUtc(year, month);
  const end = endOfMonthUtc(year, month);

  const holidays = await prisma.holiday.findMany({
    where: { tenantId, date: { gte: start, lte: end } },
    select: { date: true }
  });
  const holidaySet = new Set(holidays.map((h) => toDateOnly(h.date)));

  const dates: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (isWeekend(d) || holidaySet.has(toDateOnly(d))) continue;
    dates.push(toDateOnly(d));
  }
  return dates;
};

/**
 * Calculates a draft payroll for one month.
 *
 * Included: active employees, resigned employees still serving, and
 * offboarded employees whose last working day falls in/after the month.
 * Employees who already have a payslip for the month are reported as
 * `skipped` instead of being paid twice.
 *
 * Loss of pay days =
 *   unpaid-leave working days (approved leave of a non-paid type)
 * + working days outside the employee's employment window
 *   (joined mid-month, or last working day before month end).
 */
export const calculateDraft = async (
  tenantId: string,
  month: number,
  year: number
) => {
  const monthStart = startOfMonthUtc(year, month);
  const monthEnd = endOfMonthUtc(year, month);
  const workingDates = await workingDatesOfMonth(tenantId, month, year);
  const workingDays = workingDates.length;

  const employees = await prisma.employee.findMany({
    where: {
      tenantId,
      joiningDate: { lte: monthEnd },
      OR: [
        { status: "ACTIVE" },
        { status: "RESIGNED" },
        { status: "OFFBOARDED", lastWorkingDay: { gte: monthStart } }
      ]
    },
    orderBy: { employeeCode: "asc" }
  });

  const [existing, unpaidLeaves] = await Promise.all([
    prisma.payslip.findMany({
      where: { month, year, employeeId: { in: employees.map((e) => e.id) } },
      select: { employeeId: true }
    }),
    prisma.leaveRequest.findMany({
      where: {
        tenantId,
        status: "APPROVED",
        leaveType: { isPaid: false },
        startDate: { lte: monthEnd },
        endDate: { gte: monthStart },
        employeeId: { in: employees.map((e) => e.id) }
      },
      select: { employeeId: true, startDate: true, endDate: true, halfDay: true }
    })
  ]);

  const alreadyPaid = new Set(existing.map((row) => row.employeeId));
  const items: DraftItem[] = [];
  const skipped: string[] = [];

  for (const employee of employees) {
    if (alreadyPaid.has(employee.id)) {
      skipped.push(employee.employeeCode);
      continue;
    }

    const joined = toDateOnly(employee.joiningDate);
    const lastDay = employee.lastWorkingDay
      ? toDateOnly(employee.lastWorkingDay)
      : null;

    const inWindow = (date: string) =>
      date >= joined && (lastDay === null || date <= lastDay);

    const windowDates = workingDates.filter(inWindow);
    const outsideWindow = workingDays - windowDates.length;

    let unpaid = 0;
    for (const leave of unpaidLeaves) {
      if (leave.employeeId !== employee.id) continue;
      const from = toDateOnly(leave.startDate);
      const to = toDateOnly(leave.endDate);
      const days = windowDates.filter((date) => date >= from && date <= to);
      unpaid += leave.halfDay && days.length === 1 ? 0.5 : days.length;
    }

    const lopDays = Math.min(workingDays, outsideWindow + unpaid);
    const reasons: string[] = [];
    if (unpaid > 0) reasons.push(`${unpaid} day(s) unpaid leave`);
    if (outsideWindow > 0) reasons.push(`${outsideWindow} day(s) outside employment`);

    const gross = round2(employee.basicSalary.add(employee.hra).add(employee.allowances));
    const lopDeduction = lopDeductionFor(gross, workingDays, D(lopDays));

    items.push({
      employeeId: employee.id,
      lopDays: D(lopDays),
      lopReason: reasons.length > 0 ? reasons.join(", ") : null,
      basicSalary: employee.basicSalary,
      hra: employee.hra,
      allowances: employee.allowances,
      fixedDeductions: employee.deductions,
      lopDeduction,
      grossSalary: gross,
      netSalary: netFor(gross, employee.deductions, lopDeduction, D(0))
    });
  }

  return { workingDays, items, skipped };
};

export const totalsOf = (
  items: Array<{
    grossSalary: Prisma.Decimal;
    fixedDeductions: Prisma.Decimal;
    lopDeduction: Prisma.Decimal;
    netSalary: Prisma.Decimal;
  }>
) => ({
  totalGross: round2(items.reduce((sum, i) => sum.add(i.grossSalary), D(0))),
  totalDeductions: round2(
    items.reduce((sum, i) => sum.add(i.fixedDeductions).add(i.lopDeduction), D(0))
  ),
  totalNet: round2(items.reduce((sum, i) => sum.add(i.netSalary), D(0)))
});
