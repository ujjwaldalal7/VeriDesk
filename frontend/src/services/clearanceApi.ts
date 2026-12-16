import api from "./api";

export const getClearanceStatus = async (
  employeeId: string
) => {
  const response = await api.get(
    `/clearances/employees/${employeeId}`
  );

  return response.data;
};

export const updateClearance = async (
  employeeId: string,
  department: "IT" | "FINANCE" | "HR",
  data: {
    status: "PENDING" | "APPROVED" | "REJECTED";
    remarks?: string;
  }
) => {
  const response = await api.patch(
    `/clearances/employees/${employeeId}/${department}`,
    data
  );

  return response.data;
};

export const resignEmployeeWithClearances = async (
  employeeId: string,
  data?: {
    resignationDate?: string;
    lastWorkingDay?: string;
  }
) => {
  const response = await api.post(
    `/clearances/employees/${employeeId}/resignation`,
    data
  );

  return response.data;
};

export interface ClearanceQueueItem {
  id: string;
  department: "IT" | "FINANCE" | "HR";
  status: "PENDING" | "REJECTED";
  remarks: string | null;
  blocker: string | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department: string;
    designation: string;
    lastWorkingDay: string | null;
  };
}

export const getClearanceQueue = async () =>
  (
    await api.get<{
      data: { departments: Array<"IT" | "FINANCE" | "HR">; items: ClearanceQueueItem[] };
    }>("/clearances/queue")
  ).data.data;

export interface ApproverUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

export const getClearanceApprovers = async () =>
  (
    await api.get<{
      data: {
        departments: Array<{ department: "IT" | "FINANCE" | "HR"; approvers: ApproverUser[] }>;
        users: ApproverUser[];
      };
    }>("/clearances/approvers")
  ).data.data;

export const setClearanceApprovers = async (
  department: "IT" | "FINANCE" | "HR",
  userIds: string[]
) => (await api.put(`/clearances/approvers/${department}`, { userIds })).data;
