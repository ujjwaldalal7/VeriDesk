import { AlertTriangle, Check, ClipboardCheck, Pencil, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import Select from "../components/ui/Select";
import Skeleton from "../components/ui/Skeleton";
import Tabs from "../components/ui/Tabs";
import Textarea from "../components/ui/Textarea";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import { useFetch } from "../hooks/useFetch";
import {
  getClearanceApprovers,
  getClearanceQueue,
  getClearanceStatus,
  setClearanceApprovers,
  updateClearance,
  type ApproverUser
} from "../services/clearanceApi";
import { getEmployees } from "../services/employeeApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDate } from "../utils/format";

type Dept = "IT" | "FINANCE" | "HR";
type Status = "PENDING" | "APPROVED" | "REJECTED";

const DEPT_LABEL: Record<Dept, string> = { IT: "IT", FINANCE: "Finance", HR: "HR" };
const DEPT_HINT: Record<Dept, string> = {
  IT: "Returns of laptops and other equipment",
  FINANCE: "Unpaid expenses and dues",
  HR: "Exit formalities and documents"
};

const personName = (u: ApproverUser) =>
  [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;

/* ---------------------------- approve / reject ---------------------------- */

function DecisionControls({
  employeeId,
  department,
  status,
  canAct,
  blocker,
  onChanged
}: {
  employeeId: string;
  department: Dept;
  status: Status;
  canAct: boolean;
  blocker: string | null;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [remarks, setRemarks] = useState("");

  const decide = async (next: Status) => {
    try {
      setBusy(true);
      const result = await updateClearance(employeeId, department, {
        status: next,
        remarks: next === "REJECTED" ? remarks.trim() : undefined
      });
      toast.success(result.message ?? `Clearance ${next.toLowerCase()}`);
      setRejecting(false);
      setRemarks("");
      onChanged();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to update clearance."));
    } finally {
      setBusy(false);
    }
  };

  if (status === "APPROVED") return null;

  if (!canAct) {
    return (
      <p className="mt-4 text-xs text-slate-500">
        Only the designated {DEPT_LABEL[department]} approver can decide this.
      </p>
    );
  }

  return (
    <div className="mt-4">
      {blocker && (
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{blocker}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || Boolean(blocker)} onClick={() => void decide("APPROVED")}>
          <Check size={15} /> Approve
        </Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => setRejecting((v) => !v)}>
          <X size={15} /> Reject
        </Button>
        {status === "REJECTED" && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void decide("PENDING")}>
            <RefreshCw size={15} /> Reopen
          </Button>
        )}
      </div>

      {rejecting && (
        <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Textarea label="What is outstanding?" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Explain what remains to be done" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button size="sm" variant="danger" loading={busy} disabled={!remarks.trim()} onClick={() => void decide("REJECTED")}>
              Reject clearance
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const statusBadge = (status: Status) => (
  <Badge variant={status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : "warning"}>
    {status === "APPROVED" ? "Approved" : status === "REJECTED" ? "Rejected" : "Pending"}
  </Badge>
);

/* ---------------------------------- queue --------------------------------- */

function QueueTab() {
  const queue = useFetch(getClearanceQueue, "queue", "Unable to load your clearance tasks.");

  if (queue.loading) return <Skeleton className="h-40 w-full" />;
  if (queue.error) return <Card className="p-8 text-center text-sm text-red-600">{queue.error}</Card>;

  const { departments = [], items = [] } = queue.data ?? {};

  if (departments.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ShieldCheck}
          title="You are not a clearance approver"
          description="HR designates who signs off IT, Finance and HR clearances. You will be notified when one needs you."
        />
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ClipboardCheck}
          title="Nothing waiting for you"
          description={`You approve ${departments.map((d) => DEPT_LABEL[d]).join(", ")} clearances. New exits will show up here.`}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {items.map((item) => {
        const name = `${item.employee.firstName} ${item.employee.lastName}`;
        return (
          <Card key={item.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={name} />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{name}</p>
                  <p className="text-xs text-slate-500">
                    {item.employee.employeeCode} · {item.employee.designation}
                    {item.employee.lastWorkingDay ? ` · last day ${fmtDate(item.employee.lastWorkingDay)}` : ""}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <Badge variant="purple" dot={false}>{DEPT_LABEL[item.department]}</Badge>
                <div className="mt-1.5">{statusBadge(item.status)}</div>
              </div>
            </div>
            {item.remarks && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Earlier remark: {item.remarks}</p>}
            <DecisionControls
              employeeId={item.employee.id}
              department={item.department}
              status={item.status}
              canAct
              blocker={item.blocker}
              onChanged={queue.reload}
            />
            {item.department === "IT" && (
              <div className="mt-3 flex gap-4 text-xs font-medium">
                <Link to={`/employees/${item.employee.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                  View employee and assets
                </Link>
                <Link to="/assets" className="text-blue-600 hover:underline dark:text-blue-400">
                  Record a return
                </Link>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* ------------------------------- by employee ------------------------------ */

function EmployeeTab() {
  const employees = useFetch(
    () => getEmployees({ status: "RESIGNED", limit: 100 }).then((r) => r.data),
    "resigned",
    "Unable to load resigned employees."
  );
  const [picked, setPicked] = useState("");
  const list = employees.data ?? [];
  const employeeId = picked || list[0]?.id || "";

  const clearances = useFetch(
    () => (employeeId ? getClearanceStatus(employeeId).then((r) => r.data.clearances as Array<{
      id: string;
      department: Dept;
      status: Status;
      remarks: string | null;
      clearedAt: string | null;
      canAct: boolean;
      blocker: string | null;
    }>) : Promise.resolve([])),
    employeeId || "none",
    "Unable to load clearances."
  );

  if (employees.loading) return <Skeleton className="h-40 w-full" />;
  if (employees.error) return <Card className="p-8 text-center text-sm text-red-600">{employees.error}</Card>;

  if (list.length === 0) {
    return (
      <Card>
        <EmptyState icon={ClipboardCheck} title="No exits in progress" description="When an employee resigns, their IT, Finance and HR clearances appear here." />
      </Card>
    );
  }

  return (
    <>
      <Card className="mb-5 p-5">
        <Select label="Resigned employee" value={employeeId} onChange={(e) => setPicked(e.target.value)}>
          {list.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.firstName} {employee.lastName} ({employee.employeeCode})
            </option>
          ))}
        </Select>
      </Card>

      {clearances.loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {(clearances.data ?? []).map((clearance) => (
            <Card key={clearance.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-white">{DEPT_LABEL[clearance.department]}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{DEPT_HINT[clearance.department]}</p>
                </div>
                {statusBadge(clearance.status)}
              </div>
              {clearance.remarks && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{clearance.remarks}</p>}
              {clearance.clearedAt && <p className="mt-2 text-xs text-slate-500">Cleared {fmtDate(clearance.clearedAt)}</p>}
              <DecisionControls
                employeeId={employeeId}
                department={clearance.department}
                status={clearance.status}
                canAct={clearance.canAct}
                blocker={clearance.blocker}
                onChanged={() => {
                  clearances.reload();
                  employees.reload();
                }}
              />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

/* -------------------------------- approvers -------------------------------- */

function ApproversTab() {
  const toast = useToast();
  const config = useFetch(getClearanceApprovers, "approvers", "Unable to load approvers.");
  const [editing, setEditing] = useState<Dept | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (config.loading) return <Skeleton className="h-40 w-full" />;
  if (config.error || !config.data) {
    return <Card className="p-8 text-center text-sm text-red-600">{config.error ?? "Unable to load approvers."}</Card>;
  }

  const { departments, users } = config.data;

  const save = async (department: Dept) => {
    try {
      setBusy(true);
      await setClearanceApprovers(department, selected);
      toast.success(`${DEPT_LABEL[department]} approvers updated`);
      setEditing(null);
      config.reload();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to save approvers."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Choose who signs off each department. When nobody is chosen for a department, HR admins handle it. Super admins can always act.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {departments.map(({ department, approvers }) => (
          <Card key={department} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">{DEPT_LABEL[department]}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{DEPT_HINT[department]}</p>
              </div>
              {editing !== department && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(department);
                    setSelected(approvers.map((a) => a.id));
                  }}
                >
                  <Pencil size={14} /> Edit
                </Button>
              )}
            </div>

            {editing === department ? (
              <div className="mt-4">
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  {users.map((user) => (
                    <li key={user.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          checked={selected.includes(user.id)}
                          onChange={(e) =>
                            setSelected((current) => (e.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id)))
                          }
                        />
                        <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{personName(user)}</span>
                        <span className="text-[10px] uppercase tracking-wide text-slate-400">{user.role.replace("_", " ")}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button size="sm" loading={busy} onClick={() => void save(department)}>Save</Button>
                </div>
              </div>
            ) : approvers.length === 0 ? (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-500 dark:bg-slate-800/50">
                Not set - HR admins approve.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {approvers.map((approver) => (
                  <li key={approver.id} className="flex items-center gap-2.5">
                    <Avatar name={personName(approver)} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{personName(approver)}</p>
                      <p className="truncate text-xs text-slate-500">{approver.email}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}

/* ---------------------------------- page ---------------------------------- */

export default function Clearances() {
  const role = useAppSelector((s) => s.auth.user?.role);
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const [tab, setTab] = useState("tasks");

  const tabs = [
    { id: "tasks", label: "My tasks" },
    ...(isAdmin ? [{ id: "employee", label: "By employee" }, { id: "approvers", label: "Approvers" }] : [])
  ];

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Offboarding"
          title="Clearances"
          description="Each department signs off before an employee is fully offboarded and exit documents unlock."
        />

        {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={setTab} />}

        {tab === "tasks" && <QueueTab />}
        {tab === "employee" && isAdmin && <EmployeeTab />}
        {tab === "approvers" && isAdmin && <ApproversTab />}
      </div>
    </div>
  );
}
