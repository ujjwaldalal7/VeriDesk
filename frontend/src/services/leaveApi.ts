import api from "./api";
import type { StepRole, StepStatus } from "./approvalApi";

export interface LeaveType {
  id: string;
  name: string;
  code: string;
  annualQuota: string | number;
  isPaid: boolean;
  isUnlimited: boolean;
  color: string;
  isActive: boolean;
}

export interface LeaveBalance {
  leaveTypeId: string;
  code: string;
  name: string;
  color: string;
  allocated: number;
  used: number;
  pending: number;
  available: number;
}

export interface LeaveRequestItem {
  id: string;
  startDate: string;
  endDate: string;
  days: number;
  halfDay: boolean;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  createdAt: string;
  leaveType: { name: string; code: string; color: string };
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department: string;
  };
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

export interface CalendarLeave {
  id: string;
  employeeId: string;
  employeeName: string;
  type: string;
  code: string;
  color: string;
  status: string;
  days: number;
  startDate: string;
  endDate: string;
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
}

export const getLeaveTypes = async () =>
  (await api.get<{ data: LeaveType[] }>("/leave/types")).data.data;

export const createLeaveType = async (data: {
  name: string;
  code: string;
  annualQuota: number;
  isPaid: boolean;
  isUnlimited: boolean;
  color: string;
}) => (await api.post("/leave/types", data)).data;

export const updateLeaveType = async (
  id: string,
  data: Partial<{ name: string; annualQuota: number; color: string; isActive: boolean }>
) => (await api.patch(`/leave/types/${id}`, data)).data;

export const getMyBalances = async () =>
  (await api.get<{ data: { year: number; balances: LeaveBalance[] } }>("/leave/balances/me"))
    .data.data;

export const getEmployeeBalances = async (employeeId: string) =>
  (
    await api.get<{ data: { year: number; balances: LeaveBalance[] } }>(
      `/leave/balances/employee/${employeeId}`
    )
  ).data.data;

export const previewLeaveDays = async (data: {
  startDate: string;
  endDate: string;
  halfDay: boolean;
}) => (await api.post<{ data: { days: number } }>("/leave/preview", data)).data.data.days;

export const applyForLeave = async (data: {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  reason?: string;
}) => (await api.post("/leave/requests", data)).data;

export const getLeaveRequests = async (
  scope: "mine" | "team" | "all",
  status?: string
) =>
  (
    await api.get<{ data: LeaveRequestItem[] }>("/leave/requests", {
      params: { scope, status }
    })
  ).data.data;

export const getLeaveCalendar = async (month: string) =>
  (
    await api.get<{ data: { leaves: CalendarLeave[]; holidays: Holiday[] } }>(
      "/leave/calendar",
      { params: { month } }
    )
  ).data.data;

export const getHolidays = async (year: number) =>
  (await api.get<{ data: Holiday[] }>("/leave/holidays", { params: { year } })).data.data;

export const addHoliday = async (data: { date: string; name: string }) =>
  (await api.post("/leave/holidays", data)).data;

export const removeHoliday = async (id: string) =>
  (await api.delete(`/leave/holidays/${id}`)).data;

export const loadHolidayPreset = async (year: number) =>
  (await api.post<{ data: { added: number } }>("/leave/holidays/preset", { year })).data.data;
