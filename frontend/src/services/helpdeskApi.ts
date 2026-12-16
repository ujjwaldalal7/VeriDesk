import api from "./api";

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "WAITING_ON_EMPLOYEE" | "RESOLVED" | "CLOSED";
export type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TicketCategory =
  | "PAYROLL"
  | "LEAVE_ATTENDANCE"
  | "DOCUMENTS"
  | "IT_ASSETS"
  | "BENEFITS"
  | "POLICY"
  | "OTHER";
export type SlaState = "ON_TRACK" | "AT_RISK" | "BREACHED" | "MET";

export interface UserBrief {
  id: string;
  email: string;
  role: string;
  firstName: string | null;
  lastName: string | null;
}

export interface Ticket {
  id: string;
  number: number;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  sla: SlaState;
  slaDueAt: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  requester: UserBrief;
  assignee: UserBrief | null;
  _count: { comments: number };
}

export interface TicketComment {
  id: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  author: UserBrief;
}

export interface TicketDetail extends Ticket {
  comments: TicketComment[];
}

export interface TicketStats {
  total: number;
  open: number;
  breached: number;
  resolved: number;
  slaCompliancePct: number | null;
  avgResolutionHours: number | null;
  avgFirstResponseHours: number | null;
  byCategory: Record<string, number>;
}

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  PAYROLL: "Payroll",
  LEAVE_ATTENDANCE: "Leave & attendance",
  DOCUMENTS: "Documents",
  IT_ASSETS: "IT & assets",
  BENEFITS: "Benefits",
  POLICY: "Policy",
  OTHER: "Other"
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  WAITING_ON_EMPLOYEE: "Waiting on employee",
  RESOLVED: "Resolved",
  CLOSED: "Closed"
};

export interface TicketFilters {
  scope: "mine" | "all";
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  search?: string;
}

export const listTickets = async (filters: TicketFilters) =>
  (await api.get<{ data: Ticket[] }>("/helpdesk/tickets", { params: filters })).data.data;

export const getTicket = async (id: string) =>
  (await api.get<{ data: TicketDetail }>(`/helpdesk/tickets/${id}`)).data.data;

export const createTicket = async (data: {
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
}) => (await api.post<{ data: Ticket }>("/helpdesk/tickets", data)).data.data;

export const addTicketComment = async (id: string, body: string, isInternal: boolean) =>
  (await api.post(`/helpdesk/tickets/${id}/comments`, { body, isInternal })).data;

export const updateTicket = async (
  id: string,
  data: Partial<{
    status: TicketStatus;
    priority: TicketPriority;
    category: TicketCategory;
    assigneeId: string | null;
  }>
) => (await api.patch<{ data: Ticket }>(`/helpdesk/tickets/${id}`, data)).data.data;

export const getAssignees = async () =>
  (await api.get<{ data: UserBrief[] }>("/helpdesk/assignees")).data.data;

export const getTicketStats = async () =>
  (await api.get<{ data: TicketStats }>("/helpdesk/stats")).data.data;
