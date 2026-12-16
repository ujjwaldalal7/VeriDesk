import api from "./api";
import type { ApprovalStatus, ApprovalStep } from "./approvalApi";

export type ExpenseCategory =
  | "TRAVEL"
  | "FOOD"
  | "ACCOMMODATION"
  | "EQUIPMENT"
  | "TRAINING"
  | "INTERNET"
  | "OTHER";
export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "PAID";

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "TRAVEL",
  "FOOD",
  "ACCOMMODATION",
  "EQUIPMENT",
  "TRAINING",
  "INTERNET",
  "OTHER"
];

export interface ExpenseClaim {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: string;
  expenseDate: string;
  description: string | null;
  receiptUrl: string | null;
  status: ExpenseStatus;
  paidAt: string | null;
  paidReference: string | null;
  createdAt: string;
  canCancel: boolean;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department: string;
  };
  approval: {
    id: string;
    status: ApprovalStatus;
    steps: Array<Pick<ApprovalStep, "order" | "approverRole" | "status" | "comment" | "actedAt">>;
  } | null;
}

export interface ExpenseSummary {
  pending: { count: number; amount: number };
  awaitingPayout: { count: number; amount: number };
  paidThisMonth: { count: number; amount: number };
}

export const listExpenses = async (scope: "mine" | "team" | "all", status?: ExpenseStatus) =>
  (
    await api.get<{ data: { claims: ExpenseClaim[]; summary: ExpenseSummary } }>(
      "/expenses",
      { params: { scope, status } }
    )
  ).data.data;

export const createExpense = async (input: {
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description?: string;
}) => (await api.post<{ data: ExpenseClaim }>("/expenses", input)).data.data;

export const uploadReceipt = async (id: string, file: File) => {
  const form = new FormData();
  form.append("file", file);
  return (
    await api.post<{ data: ExpenseClaim }>(`/expenses/${id}/receipt`, form, {
      headers: { "Content-Type": "multipart/form-data" }
    })
  ).data.data;
};

export const payExpense = async (id: string, reference?: string) =>
  (await api.post(`/expenses/${id}/pay`, { reference })).data;
