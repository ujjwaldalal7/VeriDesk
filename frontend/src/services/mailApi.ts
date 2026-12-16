import api from "./api";

export interface MailSummary {
  id: string;
  kind: string;
  toEmail: string;
  subject: string;
  link: string | null;
  status: "CAPTURED" | "SENT" | "FAILED";
  provider: string;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
  readAt: string | null;
}

export interface MailDetail extends MailSummary {
  html: string;
  text: string;
}

export interface MailListResponse {
  success: boolean;
  data: {
    messages: MailSummary[];
    delivery: { mode: "smtp" | "outbox"; redirectTo: string | null };
  };
}

export const listMail = async () =>
  (await api.get<MailListResponse>("/mail")).data;

export const getMail = async (id: string) =>
  (await api.get<{ success: boolean; data: MailDetail }>(`/mail/${id}`)).data;
