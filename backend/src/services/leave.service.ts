import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { addDays, isWeekend, toDateOnly } from "../utils/dates.js";
import { registerApprovalHandler } from "./approval.service.js";

type Tx = Prisma.TransactionClient;

const DEFAULT_LEAVE_TYPES = [
  { code: "CL", name: "Casual Leave", annualQuota: 12, isPaid: true, isUnlimited: false, color: "#6366F1" },
  { code: "SL", name: "Sick Leave", annualQuota: 10, isPaid: true, isUnlimited: false, color: "#EF4444" },
  { code: "PL", name: "Privilege Leave", annualQuota: 15, isPaid: true, isUnlimited: false, color: "#10B981" },
  { code: "LOP", name: "Loss of Pay", annualQuota: 0, isPaid: false, isUnlimited: true, color: "#94A3B8" }
];

/** Every tenant gets a sensible starting set the first time leave is used. */
export const ensureLeaveDefaults = async (tenantId: string) => {
  const count = await prisma.leaveType.count({ where: { tenantId } });
  if (count > 0) return;

  await prisma.leaveType.createMany({
    data: DEFAULT_LEAVE_TYPES.map((t) => ({ ...t, tenantId })),
    skipDuplicates: true
  });
};

/** Employees who join mid-year get a pro-rated quota, rounded to 0.5. */
const proratedQuota = (
  annualQuota: number,
  joiningDate: Date,
  year: number
) => {
  if (joiningDate.getUTCFullYear() !== year) return annualQuota;
  const monthsLeft = 12 - joiningDate.getUTCMonth();
  return Math.round(((annualQuota * monthsLeft) / 12) * 2) / 2;
};

export const ensureBalances = async (
  employee: { id: string; tenantId: string; joiningDate: Date },
  year: number
) => {
  await ensureLeaveDefaults(employee.tenantId);

  const types = await prisma.leaveType.findMany({
    where: { tenantId: employee.tenantId, isActive: true, isUnlimited: false }
  });

  await prisma.leaveBalance.createMany({
    data: types.map((type) => ({
      employeeId: employee.id,
      leaveTypeId: type.id,
      year,
      allocated: proratedQuota(
        Number(type.annualQuota),
        employee.joiningDate,
        year
      )
    })),
    skipDuplicates: true
  });

  return prisma.leaveBalance.findMany({
    where: { employeeId: employee.id, year },
    include: { leaveType: true },
    orderBy: { leaveType: { code: "asc" } }
  });
};

/** Working days in [start, end]; weekends and tenant holidays don't count. */
export const countWorkingDays = async (
  tenantId: string,
  start: Date,
  end: Date,
  halfDay: boolean
) => {
  const holidays = await prisma.holiday.findMany({
    where: { tenantId, date: { gte: start, lte: end } },
    select: { date: true }
  });
  const holidaySet = new Set(holidays.map((h) => toDateOnly(h.date)));

  let days = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (isWeekend(d) || holidaySet.has(toDateOnly(d))) continue;
    days += 1;
  }

  if (halfDay && days === 1 && toDateOnly(start) === toDateOnly(end)) {
    return 0.5;
  }

  return days;
};

const decimal = (n: number) => new Prisma.Decimal(n);

const getLeave = async (tx: Tx, id: string) => {
  const leave = await tx.leaveRequest.findUnique({
    where: { id },
    include: { leaveType: true }
  });
  return leave;
};

const settle = async (
  tx: Tx,
  id: string,
  status: "APPROVED" | "REJECTED" | "CANCELLED"
) => {
  const leave = await getLeave(tx, id);
  if (!leave) return;

  await tx.leaveRequest.update({ where: { id }, data: { status } });

  if (leave.leaveType.isUnlimited) return;

  const year = leave.startDate.getUTCFullYear();
  const days = decimal(Number(leave.days));

  await tx.leaveBalance.updateMany({
    where: {
      employeeId: leave.employeeId,
      leaveTypeId: leave.leaveTypeId,
      year
    },
    data:
      status === "APPROVED"
        ? { pending: { decrement: days }, used: { increment: days } }
        : { pending: { decrement: days } }
  });
};

registerApprovalHandler("LEAVE", {
  onApproved: (tx, id) => settle(tx, id, "APPROVED"),
  onRejected: (tx, id) => settle(tx, id, "REJECTED"),
  onCancelled: (tx, id) => settle(tx, id, "CANCELLED")
});
