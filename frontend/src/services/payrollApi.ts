import api from "./api";

export interface PayrollRun {
  id: string;
  month: number;
  year: number;
  workingDays: number;
  status: "DRAFT" | "FINALIZED";
  totalGross: string;
  totalDeductions: string;
  totalNet: string;
  finalizedAt: string | null;
  createdAt: string;
  employees?: number;
}

export interface PayrollItem {
  id: string;
  lopDays: string;
  lopReason: string | null;
  basicSalary: string;
  hra: string;
  allowances: string;
  fixedDeductions: string;
  lopDeduction: string;
  adjustment: string;
  adjustmentNote: string | null;
  grossSalary: string;
  netSalary: string;
  payslipId: string | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department: string;
    designation: string;
    status: string;
    bankLast4: string | null;
    bankIfsc: string | null;
  };
}

export interface PayrollRunDetail extends PayrollRun {
  items: PayrollItem[];
}

export const listPayrollRuns = async () =>
  (await api.get<{ data: PayrollRun[] }>("/payroll/runs")).data.data;

export const createPayrollRun = async (month: number, year: number) =>
  (await api.post<{ data: PayrollRun & { skipped: string[] } }>("/payroll/runs", { month, year }))
    .data.data;

export const getPayrollRun = async (id: string) =>
  (await api.get<{ data: PayrollRunDetail }>(`/payroll/runs/${id}`)).data.data;

export const updatePayrollItem = async (
  runId: string,
  itemId: string,
  input: { lopDays?: number; adjustment?: number; adjustmentNote?: string }
) => (await api.patch(`/payroll/runs/${runId}/items/${itemId}`, input)).data;

export const deletePayrollRun = async (id: string) =>
  (await api.delete(`/payroll/runs/${id}`)).data;

export const finalizePayrollRun = async (id: string) =>
  (await api.post<{ message: string; data: { created: number; skipped: number } }>(
    `/payroll/runs/${id}/finalize`
  )).data;

export const downloadPayrollCsv = async (id: string, filename: string) => {
  const response = await api.get(`/payroll/runs/${id}/export`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data as Blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
