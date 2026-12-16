import api from "./api";

export interface AnalyticsOverview {
  scope: "company" | "team";
  headcount: {
    total: number;
    active: number;
    byDepartment: Array<{ department: string; count: number }>;
    trend: Array<{ month: string; headcount: number; joiners: number; leavers: number }>;
    attritionPct: number;
    leaversLast12: number;
  };
  today: {
    present: number;
    onLeave: Array<{ id: string; name: string; code: string }>;
    newJoiners: Array<{ id: string; name: string; designation: string; joiningDate: string }>;
    upcomingJoiners: Array<{ id: string; name: string; designation: string; joiningDate: string }>;
    anniversaries: Array<{ id: string; name: string; years: number; day: number }>;
  };
  leave: {
    byType: Array<{ code: string; name: string; color: string; days: number }>;
    pendingApprovals: number;
  };
  helpdesk: { open: number; breached: number } | null;
  recruitment: { openJobs: number; funnel: Record<string, number> } | null;
  operations: {
    assets: { total: number; assigned: number; available: number; inRepair: number };
    expenses: { awaitingPayoutCount: number; awaitingPayoutAmount: number };
    lastPayroll: { month: number; year: number; totalNet: number } | null;
  } | null;
}

export const getAnalyticsOverview = async () =>
  (await api.get<{ data: AnalyticsOverview }>("/analytics/overview")).data.data;

export interface OrgNode {
  id: string;
  name: string;
  designation: string;
  department: string;
  status: string;
  managerId: string | null;
  isMe: boolean;
}

export const getOrgChart = async () =>
  (await api.get<{ data: OrgNode[] }>("/org/chart")).data.data;
