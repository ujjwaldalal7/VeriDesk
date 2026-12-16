import api from "./api";
import type { StepRole, StepStatus } from "./approvalApi";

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

export interface AttendanceDay {
  date: string;
  status: DayStatus;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
  holiday: string | null;
  source: string | null;
}

export interface MonthSummary {
  present: number;
  halfDay: number;
  absent: number;
  onLeave: number;
  incomplete: number;
  holidays: number;
  workedMinutes: number;
}

export interface MonthView {
  year: number;
  month: number;
  days: AttendanceDay[];
  summary: MonthSummary;
}

export interface TeamRow {
  employeeId: string;
  name: string;
  employeeCode: string;
  department: string;
  status: DayStatus;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
}

export interface TeamBoard {
  date: string;
  holiday: string | null;
  rows: TeamRow[];
  totals: { total: number; present: number; onLeave: number; notIn: number };
}

export interface ReportRow extends MonthSummary {
  employeeCode: string;
  name: string;
  department: string;
  workedHours: number;
}

export interface RegularizationItem {
  id: string;
  date: string;
  requestedCheckIn: string;
  requestedCheckOut: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  employee: { firstName: string; lastName: string; employeeCode: string };
  approval: {
    id: string;
    steps: Array<{
      order: number;
      approverRole: StepRole;
      status: StepStatus;
      comment: string | null;
      actedAt: string | null;
    }>;
  } | null;
}

/** The user's local calendar date, which is what attendance is keyed on. */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const checkIn = async () =>
  (await api.post("/attendance/check-in", { date: localDate() })).data;

export const checkOut = async () =>
  (await api.post("/attendance/check-out", { date: localDate() })).data;

export const getMyAttendance = async (month: string) =>
  (
    await api.get<{ data: MonthView }>("/attendance/me", {
      params: { month, today: localDate() }
    })
  ).data.data;

export const getTeamBoard = async (date?: string) =>
  (await api.get<{ data: TeamBoard }>("/attendance/team", { params: { date } })).data.data;

export const getAttendanceReport = async (month: string) =>
  (
    await api.get<{ data: { month: string; rows: ReportRow[] } }>("/attendance/report", {
      params: { month }
    })
  ).data.data;

export const requestRegularization = async (data: {
  date: string;
  checkIn: string;
  checkOut: string;
  reason: string;
}) => (await api.post("/attendance/regularizations", data)).data;

export const getRegularizations = async (scope: "mine" | "team") =>
  (
    await api.get<{ data: RegularizationItem[] }>("/attendance/regularizations", {
      params: { scope }
    })
  ).data.data;
