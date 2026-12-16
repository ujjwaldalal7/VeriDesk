import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  addDays,
  endOfMonthUtc,
  isWeekend,
  startOfMonthUtc,
  toDateOnly
} from "../utils/dates.js";
import { registerApprovalHandler } from "./approval.service.js";

type Tx = Prisma.TransactionClient;

/** Worked time needed for a full / half day. */
export const FULL_DAY_MINUTES = 6 * 60;
export const HALF_DAY_MINUTES = 3 * 60;

export type DayStatus =
  | "PRESENT"
  | "HALF_DAY"
  | "INCOMPLETE"
  | "CHECKED_IN"
  | "ABSENT"
  | "ON_LEAVE"
  | "HOLIDAY"
  | "WEEKEND"
  | "NOT_MARKED"
  | "NA";

export const minutesBetween = (from: Date, to: Date) =>
  Math.max(0, Math.round((to.getTime() - from.getTime()) / 60000));

const classifyWorked = (minutes: number): DayStatus =>
  minutes >= FULL_DAY_MINUTES
    ? "PRESENT"
    : minutes >= HALF_DAY_MINUTES
      ? "HALF_DAY"
      : "INCOMPLETE";

interface DayInput {
  date: Date;
  today: Date;
  joiningDate: Date;
  record?: { checkIn: Date | null; checkOut: Date | null; workedMinutes: number | null };
  onLeave: boolean;
  holiday?: string;
}

export const computeDayStatus = ({
  date,
  today,
  joiningDate,
  record,
  onLeave,
  holiday
}: DayInput): DayStatus => {
  if (date < joiningDate) return "NA";

  if (record?.checkIn) {
    if (!record.checkOut) {
      return toDateOnly(date) === toDateOnly(today) ? "CHECKED_IN" : "INCOMPLETE";
    }
    return classifyWorked(record.workedMinutes ?? 0);
  }

  if (isWeekend(date)) return "WEEKEND";
  if (holiday) return "HOLIDAY";
  if (onLeave) return "ON_LEAVE";
  if (date > today) return "NA";
  if (toDateOnly(date) === toDateOnly(today)) return "NOT_MARKED";
  return "ABSENT";
};

export const todayUtc = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

interface MonthEmployee {
  id: string;
  tenantId: string;
  joiningDate: Date;
}

export const buildMonthView = async (
  employee: MonthEmployee,
  year: number,
  month1: number,
  clientToday?: Date
) => {
  const from = startOfMonthUtc(year, month1);
  const to = endOfMonthUtc(year, month1);
  const today = clientToday ?? todayUtc();

  const [records, leaves, holidays] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { employeeId: employee.id, date: { gte: from, lte: to } }
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: employee.id,
        status: "APPROVED",
        startDate: { lte: to },
        endDate: { gte: from }
      },
      select: { startDate: true, endDate: true }
    }),
    prisma.holiday.findMany({
      where: { tenantId: employee.tenantId, date: { gte: from, lte: to } }
    })
  ]);

  const recordByDate = new Map(records.map((r) => [toDateOnly(r.date), r]));
  const holidayByDate = new Map(holidays.map((h) => [toDateOnly(h.date), h.name]));

  const days: Array<{
    date: string;
    status: DayStatus;
    checkIn: string | null;
    checkOut: string | null;
    workedMinutes: number | null;
    holiday: string | null;
    source: string | null;
  }> = [];

  const summary = {
    present: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    incomplete: 0,
    holidays: 0,
    workedMinutes: 0
  };

  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = toDateOnly(d);
    const record = recordByDate.get(key);
    const status = computeDayStatus({
      date: d,
      today,
      joiningDate: employee.joiningDate,
      record,
      onLeave: leaves.some((l) => l.startDate <= d && l.endDate >= d),
      holiday: holidayByDate.get(key)
    });

    if (status === "PRESENT") summary.present += 1;
    if (status === "HALF_DAY") summary.halfDay += 1;
    if (status === "ABSENT") summary.absent += 1;
    if (status === "ON_LEAVE") summary.onLeave += 1;
    if (status === "INCOMPLETE") summary.incomplete += 1;
    if (status === "HOLIDAY") summary.holidays += 1;
    summary.workedMinutes += record?.workedMinutes ?? 0;

    days.push({
      date: key,
      status,
      checkIn: record?.checkIn?.toISOString() ?? null,
      checkOut: record?.checkOut?.toISOString() ?? null,
      workedMinutes: record?.workedMinutes ?? null,
      holiday: holidayByDate.get(key) ?? null,
      source: record?.source ?? null
    });
  }

  return { year, month: month1, days, summary };
};

/* ------------------------- regularisation handlers ----------------------- */

const settle = async (
  tx: Tx,
  id: string,
  status: "APPROVED" | "REJECTED" | "CANCELLED"
) => {
  const request = await tx.regularizationRequest.update({
    where: { id },
    data: { status }
  });

  if (status !== "APPROVED") return;

  const worked = minutesBetween(request.requestedCheckIn, request.requestedCheckOut);

  await tx.attendanceRecord.upsert({
    where: {
      employeeId_date: { employeeId: request.employeeId, date: request.date }
    },
    update: {
      checkIn: request.requestedCheckIn,
      checkOut: request.requestedCheckOut,
      workedMinutes: worked,
      source: "REGULARIZED"
    },
    create: {
      tenantId: request.tenantId,
      employeeId: request.employeeId,
      date: request.date,
      checkIn: request.requestedCheckIn,
      checkOut: request.requestedCheckOut,
      workedMinutes: worked,
      source: "REGULARIZED"
    }
  });
};

registerApprovalHandler("ATTENDANCE_REGULARIZATION", {
  onApproved: (tx, id) => settle(tx, id, "APPROVED"),
  onRejected: (tx, id) => settle(tx, id, "REJECTED"),
  onCancelled: (tx, id) => settle(tx, id, "CANCELLED")
});
