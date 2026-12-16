import api from "./api";

export type CandidateStage = "APPLIED" | "SCREENING" | "INTERVIEW" | "OFFER" | "HIRED" | "REJECTED";
export type JobStatus = "OPEN" | "ON_HOLD" | "CLOSED";

export const STAGES: Array<{ id: CandidateStage; label: string; tone: string }> = [
  { id: "APPLIED", label: "Applied", tone: "bg-slate-400" },
  { id: "SCREENING", label: "Screening", tone: "bg-sky-500" },
  { id: "INTERVIEW", label: "Interview", tone: "bg-violet-500" },
  { id: "OFFER", label: "Offer", tone: "bg-amber-500" },
  { id: "HIRED", label: "Hired", tone: "bg-emerald-500" },
  { id: "REJECTED", label: "Rejected", tone: "bg-rose-400" }
];

export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  openings: number;
  description: string;
  status: JobStatus;
  candidateCount: number;
  byStage: Record<string, number>;
  createdAt: string;
}

export type OfferStatus = "SENT" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "EXPIRED";

export interface JobOffer {
  id: string;
  candidateId: string;
  designation: string;
  department: string;
  joiningDate: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  deductions: number;
  netMonthly: number;
  status: OfferStatus;
  expiresAt: string;
  respondedAt: string | null;
  declineReason: string | null;
  docNumber: string;
  verificationHash: string;
  offerUrl: string;
  createdAt: string;
}

export interface SendOfferInput {
  designation: string;
  department: string;
  joiningDate: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  deductions: number;
  validDays: number;
}

export interface Candidate {
  id: string;
  jobId: string;
  name: string;
  email: string;
  phone: string | null;
  source: string | null;
  resumeUrl: string | null;
  rating: number | null;
  stage: CandidateStage;
  expectedSalary: number | null;
  hiredEmployeeId: string | null;
  /** Status of the latest offer, if any. */
  offerStatus?: OfferStatus | null;
  createdAt: string;
  updatedAt: string;
  job: { id: string; title: string; department: string };
}

export interface CandidateEventItem {
  id: string;
  type: "STAGE" | "NOTE";
  fromStage: CandidateStage | null;
  toStage: CandidateStage | null;
  body: string | null;
  createdAt: string;
  actor: { email: string; firstName: string | null; lastName: string | null } | null;
}

export interface CandidateDetail extends Candidate {
  events: CandidateEventItem[];
  offers: JobOffer[];
}

export interface HireInput {
  employeeCode: string;
  sendInvite: boolean;
}

export const listJobs = async () =>
  (await api.get<{ data: Job[] }>("/recruitment/jobs")).data.data;

export const createJob = async (data: {
  title: string;
  department: string;
  location: string;
  employmentType: string;
  openings: number;
  description: string;
}) => (await api.post("/recruitment/jobs", data)).data;

export const updateJob = async (id: string, data: Partial<{ status: JobStatus; openings: number }>) =>
  (await api.patch(`/recruitment/jobs/${id}`, data)).data;

export const listCandidates = async (jobId?: string) =>
  (await api.get<{ data: Candidate[] }>("/recruitment/candidates", { params: { jobId } })).data.data;

export const getCandidate = async (id: string) =>
  (await api.get<{ data: CandidateDetail }>(`/recruitment/candidates/${id}`)).data.data;

export const createCandidate = async (data: {
  jobId: string;
  name: string;
  email: string;
  phone?: string;
  source?: string;
  resumeUrl?: string;
  expectedSalary?: number;
}) => (await api.post("/recruitment/candidates", data)).data;

export const updateCandidate = async (id: string, data: { rating?: number | null }) =>
  (await api.patch(`/recruitment/candidates/${id}`, data)).data;

export const moveCandidate = async (id: string, stage: CandidateStage, note?: string) =>
  (await api.post(`/recruitment/candidates/${id}/move`, { stage, note })).data;

export const addCandidateNote = async (id: string, body: string) =>
  (await api.post(`/recruitment/candidates/${id}/notes`, { body })).data;

export const getNextEmployeeCode = async () =>
  (await api.get<{ data: { code: string } }>("/recruitment/next-employee-code")).data.data.code;

export const hireCandidate = async (id: string, data: HireInput) =>
  (
    await api.post<{
      data: {
        employeeId: string;
        employeeCode: string;
        invite: { inviteUrl: string; emailStatus: string } | null;
        inviteError: string | null;
      };
    }>(`/recruitment/candidates/${id}/hire`, data)
  ).data.data;

export const sendOffer = async (candidateId: string, data: SendOfferInput) =>
  (
    await api.post<{ data: { offer: JobOffer; emailStatus: string } }>(
      `/recruitment/candidates/${candidateId}/offer`,
      data
    )
  ).data.data;

export const withdrawOffer = async (offerId: string) =>
  (await api.post(`/recruitment/offers/${offerId}/withdraw`)).data;

export const resendOffer = async (offerId: string) =>
  (await api.post<{ data: { emailStatus: string } }>(`/recruitment/offers/${offerId}/resend`)).data.data;

/** Opens the offer letter PDF in a new tab (the API needs the auth header). */
export const openOfferPdf = async (offerId: string) => {
  const response = await api.get<Blob>(`/recruitment/offers/${offerId}/pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  window.open(url, "_blank", "noopener");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/* Candidate-facing (public) */

export interface PublicOffer {
  company: { name: string; logoUrl: string | null };
  candidateName: string;
  designation: string;
  department: string;
  joiningDate: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  deductions: number;
  netMonthly: number;
  status: OfferStatus;
  expiresAt: string;
  respondedAt: string | null;
  documentNumber: string;
  verificationHash: string;
}

export const getPublicOffer = async (token: string) =>
  (await api.get<{ data: PublicOffer }>(`/offers/${token}`)).data.data;

export const acceptPublicOffer = async (token: string) => (await api.post(`/offers/${token}/accept`)).data;

export const declinePublicOffer = async (token: string, reason?: string) =>
  (await api.post(`/offers/${token}/decline`, { reason })).data;
