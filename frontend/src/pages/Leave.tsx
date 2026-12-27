import { CalendarDays, CalendarPlus, Plus, Trash2, Wand2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import StepTimeline from "../components/approvals/StepTimeline";
import ApplyLeaveModal from "../components/leave/ApplyLeaveModal";
import LeaveCalendar from "../components/leave/LeaveCalendar";
import Avatar from "../components/ui/Avatar";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Input from "../components/ui/Input";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import StatusBadge from "../components/ui/StatusBadge";
import Tabs from "../components/ui/Tabs";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import { cancelApproval } from "../services/approvalApi";
import {
  addHoliday,
  getHolidays,
  getLeaveRequests,
  getLeaveTypes,
  getMyBalances,
  loadHolidayPreset,
  removeHoliday,
  updateLeaveType,
  type Holiday,
  type LeaveBalance,
  type LeaveRequestItem,
  type LeaveType
} from "../services/leaveApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDate, fmtDateRange } from "../utils/format";

function BalanceCard({ balance }: { balance: LeaveBalance }) {
  const pct = balance.allocated > 0 ? Math.min(100, ((balance.used + balance.pending) / balance.allocated) * 100) : 0;
  const usedPct = balance.allocated > 0 ? Math.min(100, (balance.used / balance.allocated) * 100) : 0;

  return (
    <Card interactive className="p-5">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: balance.color }} />
          {balance.name}
        </p>
        <span className="text-xs text-slate-400">{balance.code}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        {balance.available}
        <span className="ml-1 text-sm font-medium text-slate-400">/ {balance.allocated} days left</span>
      </p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="relative h-full">
          <div className="absolute inset-y-0 left-0 rounded-full opacity-40" style={{ width: `${pct}%`, backgroundColor: balance.color }} />
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${usedPct}%`, backgroundColor: balance.color }} />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {balance.used} used{balance.pending > 0 ? ` · ${balance.pending} pending` : ""}
      </p>
    </Card>
  );
}

function RequestsTable({
  rows,
  showEmployee,
  onCancel
}: {
  rows: LeaveRequestItem[];
  showEmployee: boolean;
  onCancel?: (row: LeaveRequestItem) => void;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title="No leave requests" description="Requests will appear here with their approval progress." />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
            <tr>
              {showEmployee && <th className="px-5 py-3 font-semibold">Employee</th>}
              <th className="px-5 py-3 font-semibold">Type</th>
              <th className="px-5 py-3 font-semibold">Dates</th>
              <th className="px-5 py-3 font-semibold">Days</th>
              <th className="px-5 py-3 font-semibold">Approval</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <tr key={row.id} className="align-top transition hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                {showEmployee && (
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={`${row.employee.firstName} ${row.employee.lastName}`} size="sm" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {row.employee.firstName} {row.employee.lastName}
                        </p>
                        <p className="text-xs text-slate-500">{row.employee.department}</p>
                      </div>
                    </div>
                  </td>
                )}
                <td className="px-5 py-4">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.leaveType.color }} />
                    {row.leaveType.name}
                  </span>
                  {row.reason && <p className="mt-0.5 max-w-52 truncate text-xs text-slate-500">{row.reason}</p>}
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                  {fmtDateRange(row.startDate, row.endDate)}
                  {row.halfDay && <span className="ml-1 text-xs text-slate-500">(half day)</span>}
                </td>
                <td className="px-5 py-4 font-semibold">{row.days}</td>
                <td className="px-5 py-4">
                  {row.approval ? (
                    <StepTimeline steps={row.approval.steps} />
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={row.status} />
                </td>
                <td className="px-5 py-4 text-right">
                  {onCancel && row.status === "PENDING" && (
                    <Button variant="ghost" size="sm" onClick={() => onCancel(row)}>
                      Cancel
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function PolicyPanel({ types, onChanged }: { types: LeaveType[]; onChanged: () => void }) {
  const toast = useToast();
  const year = new Date().getFullYear();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [hYear, setHYear] = useState(year);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [quotas, setQuotas] = useState<Record<string, string>>({});

  const loadHolidays = useCallback(async () => {
    try {
      setHolidays(await getHolidays(hYear));
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load holidays."));
    }
  }, [hYear, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadHolidays(), 0);
    return () => window.clearTimeout(timer);
  }, [loadHolidays]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      await loadHolidays();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Action failed."));
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="p-5">
        <h3 className="font-semibold text-slate-900 dark:text-white">Leave types & yearly quota</h3>
        <p className="mt-1 text-xs text-slate-500">Quota applies to every employee (pro-rated in their joining year).</p>
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {types.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.color }} />
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{t.name}</p>
                <p className="text-xs text-slate-500">{t.isPaid ? "Paid" : "Unpaid"}{t.isUnlimited ? " · no balance limit" : ""}</p>
              </div>
              {!t.isUnlimited && (
                <Input
                  type="number"
                  min={0}
                  className="!h-9 w-24"
                  value={quotas[t.id] ?? String(Number(t.annualQuota))}
                  onChange={(e) => setQuotas((q) => ({ ...q, [t.id]: e.target.value }))}
                  onBlur={() => {
                    const value = Number(quotas[t.id]);
                    if (quotas[t.id] !== undefined && value !== Number(t.annualQuota)) {
                      void run(async () => {
                        await updateLeaveType(t.id, { annualQuota: value });
                        onChanged();
                      }, `${t.name} quota updated for new balances`);
                    }
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900 dark:text-white">Holidays</h3>
          <div className="flex items-center gap-2">
            <Input type="number" className="!h-9 w-24" value={hYear} onChange={(e) => setHYear(Number(e.target.value))} />
            <Button variant="outline" size="sm" onClick={() => run(() => loadHolidayPreset(hYear), "Common holidays added")}>
              <Wand2 size={14} /> Add common
            </Button>
          </div>
        </div>

        <form
          className="mt-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await addHoliday({ date, name });
              setDate("");
              setName("");
            }, "Holiday added");
          }}
        >
          <Input type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Diwali" required />
          <Button type="submit" className="shrink-0">
            <Plus size={16} />
          </Button>
        </form>

        <ul className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {holidays.length === 0 ? (
            <li className="py-8 text-center text-sm text-slate-500">No holidays for {hYear}.</li>
          ) : (
            holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between py-2.5 text-sm">
                <span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{h.name}</span>
                  <span className="ml-2 text-slate-500">{fmtDate(h.date)}</span>
                </span>
                <Button variant="ghost" size="sm" onClick={() => run(() => removeHoliday(h.id), "Holiday removed")} aria-label="Remove holiday">
                  <Trash2 size={15} />
                </Button>
              </li>
            ))
          )}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          “Add common” inserts fixed-date national holidays only. Add festival dates manually.
        </p>
      </Card>
    </div>
  );
}

export default function Leave() {
  const toast = useToast();
  const role = useAppSelector((s) => s.auth.user?.role);
  const isStaff = role !== "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";

  const [tab, setTab] = useState("mine");
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[] | null>(null);
  const [mine, setMine] = useState<LeaveRequestItem[]>([]);
  const [team, setTeam] = useState<LeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyOpen, setApplyOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [t, b, m, tm] = await Promise.all([
        getLeaveTypes(),
        getMyBalances().then((d) => d.balances).catch(() => null),
        getLeaveRequests("mine").catch(() => [] as LeaveRequestItem[]),
        isStaff ? getLeaveRequests(isAdmin ? "all" : "team") : Promise.resolve([] as LeaveRequestItem[])
      ]);
      setTypes(t);
      setBalances(b);
      setMine(m);
      setTeam(tm);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load leave data."));
    } finally {
      setLoading(false);
    }
  }, [isStaff, isAdmin, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const cancel = async (row: LeaveRequestItem) => {
    if (!row.approval) return;
    try {
      await cancelApproval(row.approval.id);
      toast.success("Leave request cancelled");
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to cancel."));
    }
  };

  const tabs = [
    { id: "mine", label: "My leave" },
    ...(isStaff ? [{ id: "team", label: isAdmin ? "Everyone" : "My team" }] : []),
    { id: "calendar", label: "Calendar" },
    ...(isAdmin ? [{ id: "policy", label: "Policy & holidays" }] : [])
  ];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Work"
          title="Leave"
          description="Balances, requests and the team calendar."
          actions={
            balances && (
              <Button onClick={() => setApplyOpen(true)}>
                <CalendarPlus size={17} /> Apply for leave
              </Button>
            )
          }
        />

        {balances && balances.length > 0 && (
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {balances.map((b) => (
              <BalanceCard key={b.leaveTypeId} balance={b} />
            ))}
          </div>
        )}

        <Tabs tabs={tabs} value={tab} onChange={setTab} />

        {loading ? (
          <Skeleton className="h-56" />
        ) : tab === "mine" ? (
          balances === null && mine.length === 0 ? (
            <Card>
              <EmptyState
                icon={CalendarDays}
                title="No employee profile linked"
                description="Leave is requested from an employee profile. Your account isn't linked to one, but you can still review requests from the other tabs."
              />
            </Card>
          ) : (
            <RequestsTable rows={mine} showEmployee={false} onCancel={cancel} />
          )
        ) : tab === "team" ? (
          <RequestsTable rows={team} showEmployee />
        ) : tab === "calendar" ? (
          <LeaveCalendar />
        ) : (
          <PolicyPanel types={types} onChanged={load} />
        )}
      </div>

      <ApplyLeaveModal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        onApplied={load}
        types={types}
        balances={balances ?? []}
      />
    </div>
  );
}
