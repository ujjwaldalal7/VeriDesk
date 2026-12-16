import api from "./api";

export type AssetCategory =
  | "LAPTOP"
  | "PHONE"
  | "MONITOR"
  | "ACCESSORY"
  | "ID_CARD"
  | "OTHER";
export type AssetStatus = "AVAILABLE" | "ASSIGNED" | "IN_REPAIR" | "RETIRED";

export const ASSET_CATEGORIES: AssetCategory[] = [
  "LAPTOP",
  "PHONE",
  "MONITOR",
  "ACCESSORY",
  "ID_CARD",
  "OTHER"
];

export interface Asset {
  id: string;
  tag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: string | null;
  notes: string | null;
  status: AssetStatus;
  holder: {
    id: string;
    assignedAt: string;
    employee: {
      id: string;
      employeeCode: string;
      firstName: string;
      lastName: string;
      department: string;
    };
  } | null;
}

export interface AssetSummary {
  AVAILABLE: number;
  ASSIGNED: number;
  IN_REPAIR: number;
  RETIRED: number;
}

export interface AssetAssignment {
  id: string;
  assignedAt: string;
  returnedAt: string | null;
  returnCondition: string | null;
  notes: string | null;
  asset: {
    id: string;
    tag: string;
    name: string;
    category: AssetCategory;
    serialNumber: string | null;
  };
}

export interface AssetHistoryEntry {
  id: string;
  assignedAt: string;
  returnedAt: string | null;
  returnCondition: string | null;
  notes: string | null;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
}

export interface AssetInput {
  tag: string;
  name: string;
  category: AssetCategory;
  serialNumber?: string;
  purchaseDate?: string;
  purchaseCost?: number;
  notes?: string;
}

export const listAssets = async (params: {
  status?: AssetStatus;
  category?: AssetCategory;
  q?: string;
}) =>
  (
    await api.get<{ data: { assets: Asset[]; summary: AssetSummary } }>("/assets", {
      params
    })
  ).data.data;

export const createAsset = async (input: AssetInput) =>
  (await api.post<{ data: Asset }>("/assets", input)).data.data;

export const updateAsset = async (
  id: string,
  input: Partial<AssetInput> & { status?: "AVAILABLE" | "IN_REPAIR" | "RETIRED" }
) => (await api.patch<{ data: Asset }>(`/assets/${id}`, input)).data.data;

export const deleteAsset = async (id: string) => (await api.delete(`/assets/${id}`)).data;

export const assignAsset = async (id: string, employeeId: string, notes?: string) =>
  (await api.post<{ data: Asset }>(`/assets/${id}/assign`, { employeeId, notes })).data.data;

export const returnAsset = async (
  id: string,
  condition: "GOOD" | "DAMAGED" | "LOST",
  notes?: string
) => (await api.post<{ data: Asset }>(`/assets/${id}/return`, { condition, notes })).data.data;

export const getAssetHistory = async (id: string) =>
  (await api.get<{ data: AssetHistoryEntry[] }>(`/assets/${id}/history`)).data.data;

export const getMyAssets = async () =>
  (await api.get<{ data: AssetAssignment[] }>("/assets/mine")).data.data;

export const getEmployeeAssets = async (employeeId: string) =>
  (await api.get<{ data: AssetAssignment[] }>(`/assets/employee/${employeeId}`)).data.data;
