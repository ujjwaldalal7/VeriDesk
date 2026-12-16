import api from "./api";

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type StepStatus = "WAITING" | "PENDING" | "APPROVED" | "REJECTED" | "SKIPPED";
export type StepRole = "MANAGER" | "HR_ADMIN" | "SUPER_ADMIN";

export interface ApprovalStep {
  id: string;
  order: number;
  approverRole: StepRole;
  status: StepStatus;
  comment: string | null;
  actedAt: string | null;
  actedBy: { id: string; email: string; role: string } | null;
}

export interface ApprovalRequest {
  id: string;
  type: "LEAVE" | "ATTENDANCE_REGULARIZATION" | "EXPENSE";
  typeLabel: string;
  summary: string;
  status: ApprovalStatus;
  payload: Record<string, unknown> | null;
  createdAt: string;
  decidedAt: string | null;
  canAct: boolean;
  canCancel: boolean;
  requesterEmployee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department: string;
  };
  steps: ApprovalStep[];
}

export interface PolicyStep {
  role: StepRole;
  minDays?: number;
  minAmount?: number;
}

export interface ApprovalPolicy {
  type: "LEAVE" | "ATTENDANCE_REGULARIZATION" | "EXPENSE";
  label: string;
  steps: PolicyStep[];
}

export type ApprovalScope = "inbox" | "mine" | "team" | "all";

export const listApprovals = async (scope: ApprovalScope, status?: ApprovalStatus) =>
  (
    await api.get<{ success: boolean; data: ApprovalRequest[] }>("/approvals", {
      params: { scope, status }
    })
  ).data.data;

export const getApprovalCounts = async () =>
  (await api.get<{ data: { inbox: number } }>("/approvals/counts")).data.data;

export const decideApproval = async (
  id: string,
  decision: "APPROVED" | "REJECTED",
  comment?: string
) => (await api.post(`/approvals/${id}/decision`, { decision, comment })).data;

export const cancelApproval = async (id: string) =>
  (await api.post(`/approvals/${id}/cancel`)).data;

export const getApprovalPolicies = async () =>
  (await api.get<{ data: ApprovalPolicy[] }>("/approvals/policies")).data.data;

export const updateApprovalPolicy = async (
  type: ApprovalPolicy["type"],
  steps: PolicyStep[]
) => (await api.put(`/approvals/policies/${type}`, { steps })).data;
