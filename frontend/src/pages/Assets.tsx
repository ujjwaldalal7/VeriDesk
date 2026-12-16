import {
  Boxes,
  CheckCircle2,
  History,
  Laptop,
  Plus,
  Search,
  Undo2,
  UserPlus,
  Wrench
} from "lucide-react";
import { useState, type FormEvent } from "react";

import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Input from "../components/ui/Input";
import Modal from "../components/ui/Modal";
import PageHeader from "../components/ui/PageHeader";
import Select from "../components/ui/Select";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import { useToast } from "../components/ui/Toast";
import { useFetch } from "../hooks/useFetch";
import {
  ASSET_CATEGORIES,
  assignAsset,
  createAsset,
  getAssetHistory,
  listAssets,
  returnAsset,
  updateAsset,
  type Asset,
  type AssetCategory,
  type AssetStatus
} from "../services/assetApi";
import { getEmployees } from "../services/employeeApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDate } from "../utils/format";

const statusBadge: Record<AssetStatus, { variant: Parameters<typeof Badge>[0]["variant"]; label: string }> = {
  AVAILABLE: { variant: "success", label: "Available" },
  ASSIGNED: { variant: "info", label: "Assigned" },
  IN_REPAIR: { variant: "warning", label: "In repair" },
  RETIRED: { variant: "neutral", label: "Retired" }
};

const categoryLabel = (c: AssetCategory) =>
  c === "ID_CARD" ? "ID card" : c.charAt(0) + c.slice(1).toLowerCase();

/* ------------------------------ add asset ------------------------------ */

function AddAssetModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    tag: "",
    name: "",
    category: "LAPTOP" as AssetCategory,
    serialNumber: "",
    purchaseDate: "",
    purchaseCost: ""
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setBusy(true);
      await createAsset({
        tag: form.tag.trim(),
        name: form.name.trim(),
        category: form.category,
        serialNumber: form.serialNumber.trim() || undefined,
        purchaseDate: form.purchaseDate || undefined,
        purchaseCost: form.purchaseCost ? Number(form.purchaseCost) : undefined
      });
      toast.success(`${form.name.trim()} added to inventory`);
      setForm({ tag: "", name: "", category: "LAPTOP", serialNumber: "", purchaseDate: "", purchaseCost: "" });
      onDone();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to add asset."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add asset" description="Register a device or item you issue to employees.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Asset tag" value={form.tag} onChange={(e) => set("tag", e.target.value)} placeholder="LAP-0042" required minLength={2} />
          <Select label="Category" value={form.category} onChange={(e) => set("category", e.target.value)}>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
          </Select>
        </div>
        <Input label="Name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="MacBook Pro 14”" required minLength={2} />
        <Input label="Serial number (optional)" value={form.serialNumber} onChange={(e) => set("serialNumber", e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Purchase date" type="date" value={form.purchaseDate} onChange={(e) => set("purchaseDate", e.target.value)} />
          <Input label="Cost (₹)" type="number" min={0} step="0.01" value={form.purchaseCost} onChange={(e) => set("purchaseCost", e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Add asset</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- assign -------------------------------- */

function AssignModal({ asset, onClose, onDone }: { asset: Asset | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [notes, setNotes] = useState("");

  const employees = useFetch(
    () => getEmployees({ limit: 100 }).then((r) => r.data.filter((e) => e.status !== "OFFBOARDED")),
    "employees",
    "Unable to load employees."
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!asset) return;
    try {
      setBusy(true);
      await assignAsset(asset.id, employeeId, notes.trim() || undefined);
      toast.success(`${asset.name} assigned`);
      setEmployeeId("");
      setNotes("");
      onDone();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to assign asset."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(asset)} onClose={onClose} title="Assign asset" description={asset ? `${asset.name} · ${asset.tag}` : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <Select label="Employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required>
          <option value="">Select an employee</option>
          {(employees.data ?? []).map((e) => (
            <option key={e.id} value={e.id}>
              {e.firstName} {e.lastName} ({e.employeeCode})
            </option>
          ))}
        </Select>
        <Input label="Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Joining kit, charger included" />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!employeeId}>Assign</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- return -------------------------------- */

function ReturnModal({ asset, onClose, onDone }: { asset: Asset | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [condition, setCondition] = useState<"GOOD" | "DAMAGED" | "LOST">("GOOD");
  const [notes, setNotes] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!asset) return;
    try {
      setBusy(true);
      await returnAsset(asset.id, condition, notes.trim() || undefined);
      toast.success(
        condition === "GOOD"
          ? `${asset.name} is back in stock`
          : condition === "DAMAGED"
            ? `${asset.name} moved to repair`
            : `${asset.name} marked lost and retired`
      );
      setCondition("GOOD");
      setNotes("");
      onDone();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to record the return."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Record return"
      description={asset?.holder ? `${asset.name} from ${asset.holder.employee.firstName} ${asset.holder.employee.lastName}` : undefined}
    >
      <form onSubmit={submit} className="space-y-4">
        <Select label="Condition" value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)}>
          <option value="GOOD">Good - return to stock</option>
          <option value="DAMAGED">Damaged - send to repair</option>
          <option value="LOST">Lost - retire asset</option>
        </Select>
        <Input label="Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Confirm return</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- history ------------------------------- */

function HistoryModal({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const history = useFetch(
    () => (asset ? getAssetHistory(asset.id) : Promise.resolve([])),
    asset?.id ?? "none",
    "Unable to load history."
  );

  return (
    <Modal open={Boolean(asset)} onClose={onClose} title="Assignment history" description={asset ? `${asset.name} · ${asset.tag}` : undefined}>
      {history.loading ? (
        <Skeleton className="h-24 w-full" />
      ) : (history.data ?? []).length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">This asset has never been assigned.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {history.data!.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <Avatar name={`${row.employee.firstName} ${row.employee.lastName}`} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {row.employee.firstName} {row.employee.lastName}
                  <span className="ml-1.5 text-xs text-slate-400">{row.employee.employeeCode}</span>
                </p>
                <p className="text-xs text-slate-500">
                  {fmtDate(row.assignedAt)} →{" "}
                  {row.returnedAt ? `${fmtDate(row.returnedAt)} (${(row.returnCondition ?? "").toLowerCase()})` : "still holding"}
                </p>
              </div>
              {!row.returnedAt && <Badge variant="info">Current</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/* --------------------------------- page -------------------------------- */

export default function Assets() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | AssetStatus>("");
  const [category, setCategory] = useState<"" | AssetCategory>("");
  const [adding, setAdding] = useState(false);
  const [assigning, setAssigning] = useState<Asset | null>(null);
  const [returning, setReturning] = useState<Asset | null>(null);
  const [viewing, setViewing] = useState<Asset | null>(null);

  const inventory = useFetch(
    () => listAssets({ q: q.trim() || undefined, status: status || undefined, category: category || undefined }),
    `${q}|${status}|${category}`,
    "Unable to load assets."
  );

  const summary = inventory.data?.summary;
  const assets = inventory.data?.assets ?? [];

  const setRepair = async (asset: Asset, next: "AVAILABLE" | "IN_REPAIR" | "RETIRED") => {
    try {
      await updateAsset(asset.id, { status: next });
      toast.success(`${asset.name} marked ${statusBadge[next].label.toLowerCase()}`);
      inventory.reload();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to update asset."));
    }
  };

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Inventory"
          title="Assets"
          description="Track laptops, phones and other equipment from issue to return. Unreturned assets block IT clearance on exit."
          actions={
            <Button onClick={() => setAdding(true)}>
              <Plus size={16} /> Add asset
            </Button>
          }
        />

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Available" value={summary?.AVAILABLE ?? "–"} icon={CheckCircle2} tone="emerald" hint="Ready to issue" />
          <StatCard label="Assigned" value={summary?.ASSIGNED ?? "–"} icon={Laptop} tone="brand" hint="With employees" />
          <StatCard label="In repair" value={summary?.IN_REPAIR ?? "–"} icon={Wrench} tone="amber" />
          <StatCard label="Retired" value={summary?.RETIRED ?? "–"} icon={Boxes} tone="violet" hint="Lost or written off" />
        </div>

        <Card className="mb-4 p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, tag or serial" className="pl-9" aria-label="Search assets" />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {(Object.keys(statusBadge) as AssetStatus[]).map((s) => (
                <option key={s} value={s}>{statusBadge[s].label}</option>
              ))}
            </Select>
            <Select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} aria-label="Filter by category">
              <option value="">All categories</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{categoryLabel(c)}</option>
              ))}
            </Select>
          </div>
        </Card>

        <Card className="overflow-hidden">
          {inventory.loading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : inventory.error ? (
            <p className="p-8 text-center text-sm text-red-600">{inventory.error}</p>
          ) : assets.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="No assets found"
              description="Add the equipment you issue to employees so returns can be checked at exit."
              action={<Button onClick={() => setAdding(true)}><Plus size={16} /> Add asset</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                  <tr>
                    {["Asset", "Category", "Status", "Assigned to", ""].map((h, i) => (
                      <th key={i} className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{asset.name}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono">{asset.tag}</span>
                          {asset.serialNumber ? ` · S/N ${asset.serialNumber}` : ""}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-300">{categoryLabel(asset.category)}</td>
                      <td className="px-5 py-3.5">
                        <Badge variant={statusBadge[asset.status].variant}>{statusBadge[asset.status].label}</Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        {asset.holder ? (
                          <div className="flex items-center gap-2.5">
                            <Avatar name={`${asset.holder.employee.firstName} ${asset.holder.employee.lastName}`} size="sm" />
                            <div>
                              <p className="text-sm text-slate-800 dark:text-slate-100">
                                {asset.holder.employee.firstName} {asset.holder.employee.lastName}
                              </p>
                              <p className="text-xs text-slate-500">since {fmtDate(asset.holder.assignedAt)}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          {asset.status === "AVAILABLE" && (
                            <Button size="sm" onClick={() => setAssigning(asset)}>
                              <UserPlus size={14} /> Assign
                            </Button>
                          )}
                          {asset.status === "ASSIGNED" && (
                            <Button size="sm" variant="outline" onClick={() => setReturning(asset)}>
                              <Undo2 size={14} /> Return
                            </Button>
                          )}
                          {asset.status === "AVAILABLE" && (
                            <Button size="sm" variant="ghost" onClick={() => void setRepair(asset, "IN_REPAIR")} aria-label="Send to repair" title="Send to repair">
                              <Wrench size={15} />
                            </Button>
                          )}
                          {asset.status === "IN_REPAIR" && (
                            <Button size="sm" variant="outline" onClick={() => void setRepair(asset, "AVAILABLE")}>
                              Repaired
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => setViewing(asset)} aria-label="History" title="Assignment history">
                            <History size={15} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <AddAssetModal open={adding} onClose={() => setAdding(false)} onDone={inventory.reload} />
      <AssignModal asset={assigning} onClose={() => setAssigning(null)} onDone={inventory.reload} />
      <ReturnModal asset={returning} onClose={() => setReturning(null)} onDone={inventory.reload} />
      <HistoryModal asset={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
