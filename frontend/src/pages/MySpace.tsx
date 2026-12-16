import { CalendarPlus, FileText, LifeBuoy, Network, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import CheckInCard from "../components/attendance/CheckInCard";
import { MyAssetsCard, MyExpensesCard } from "../components/employee/MySpaceCards";
import ApplyLeaveModal from "../components/leave/ApplyLeaveModal";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import {
  checkIn,
  checkOut,
  getMyAttendance,
  localDate,
  type AttendanceDay
} from "../services/attendanceApi";
import { listTickets, STATUS_LABELS, type Ticket } from "../services/helpdeskApi";
import {
  getLeaveRequests,
  getLeaveTypes,
  getMyBalances,
  type LeaveBalance,
  type LeaveRequestItem,
  type LeaveType
} from "../services/leaveApi";
import { getMyPayslips } from "../services/payslipApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDateRange, timeAgo, friendlyName } from "../utils/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface PayslipRow {
  id: string;
  month: number;
  year: number;
  netSalary: string | number;
}

const money = (value: string | number) =>
  `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

const leaveBadge = (status: LeaveRequestItem["status"]) =>
  status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : status === "PENDING" ? "warning" : "neutral";

export default function MySpace() {
  const toast = useToast();
  const user = useAppSelector((s) => s.auth.user);

  const [today, setToday] = useState<AttendanceDay | undefined>();
  const [balances, setBalances] = useState<LeaveBalance[] | null>(null);
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [requests, setRequests] = useState<LeaveRequestItem[]>([]);
  const [payslip, setPayslip] = useState<PayslipRow | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [busy, setBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);

  const load = useCallback(async () => {
    const month = localDate().slice(0, 7);
    // Each panel loads independently so one failure doesn't blank the page.
    const [att, bal, req, pay, tix, lt] = await Promise.allSettled([
      getMyAttendance(month),
      getMyBalances(),
      getLeaveRequests("mine"),
      getMyPayslips(),
      listTickets({ scope: "mine" }),
      getLeaveTypes()
    ]);

    if (att.status === "fulfilled") setToday(att.value.days.find((d) => d.date === localDate()));
    if (lt.status === "fulfilled") setTypes(lt.value);
    if (bal.status === "fulfilled") setBalances(bal.value.balances);
    else {
      setBalances([]);
      setHasProfile(false);
    }
    if (req.status === "fulfilled") setRequests(req.value.slice(0, 4));
    if (pay.status === "fulfilled") {
      const list = (pay.value?.data?.payslips ?? []) as PayslipRow[];
      setPayslip(list[0] ?? null);
    }
    if (tix.status === "fulfilled") setTickets(tix.value.filter((t) => t.status !== "CLOSED" && t.status !== "RESOLVED").slice(0, 3));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const mark = async (action: "in" | "out") => {
    try {
      setBusy(true);
      await (action === "in" ? checkIn() : checkOut());
      toast.success(action === "in" ? "Checked in. Have a good day!" : "Checked out. See you tomorrow!");
      await load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to record attendance."));
    } finally {
      setBusy(false);
    }
  };

  const name = friendlyName(user?.email);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="My Space"
          title={`${greeting()}, ${name}`}
          description="Your day, your time off and your pay, all in one place."
          actions={
            <Button onClick={() => setApplyOpen(true)} disabled={!hasProfile}>
              <CalendarPlus size={16} /> Apply for leave
            </Button>
          }
        />

        {!hasProfile && (
          <Card className="mb-6 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            Your account isn't linked to an employee profile yet, so leave and attendance are unavailable. Ask HR to complete your onboarding.
          </Card>
        )}

        <div className="space-y-6">
          <CheckInCard today={today} busy={busy} onCheckIn={() => mark("in")} onCheckOut={() => mark("out")} />

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Leave balances */}
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900 dark:text-white">Leave balance</h2>
                <Link to="/leave" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">View all</Link>
              </div>

              {!balances ? (
                <Skeleton className="h-28" />
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {balances.map((b) => (
                    <div key={b.leaveTypeId} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} /> {b.name}
                      </p>
                      <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {b.allocated === -1 ? "∞" : b.available}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {b.allocated === -1 ? `${b.used} taken` : `of ${b.allocated} · ${b.used} used`}
                      </p>
                    </div>
                  ))}
                  {balances.length === 0 && <p className="col-span-full py-6 text-center text-sm text-slate-400">No leave types configured.</p>}
                </div>
              )}

              {requests.length > 0 && (
                <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {requests.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate text-slate-700 dark:text-slate-300">
                        {r.leaveType.name} · {fmtDateRange(r.startDate, r.endDate)}
                      </span>
                      <Badge variant={leaveBadge(r.status)} dot>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Payslip */}
            <Card className="flex flex-col p-5">
              <h2 className="mb-4 font-semibold text-slate-900 dark:text-white">Latest payslip</h2>
              {payslip ? (
                <div className="flex flex-1 flex-col">
                  <p className="text-sm text-slate-500">{MONTHS[payslip.month - 1]} {payslip.year}</p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">{money(payslip.netSalary)}</p>
                  <p className="text-xs text-slate-400">Net pay</p>
                  <Link to="/payslips" className="mt-auto pt-5">
                    <Button variant="outline" className="w-full"><Wallet size={16} /> View payslips</Button>
                  </Link>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-slate-400">No payslips issued yet.</p>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <MyExpensesCard />
            <MyAssetsCard />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Tickets */}
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900 dark:text-white">Open HR requests</h2>
                <Link to="/helpdesk" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Raise a ticket</Link>
              </div>
              {tickets.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">Nothing open. Need help? Raise a request with HR.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tickets.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate text-slate-700 dark:text-slate-300">
                        <span className="mr-2 text-slate-400">#{t.number}</span>{t.subject}
                      </span>
                      <span className="shrink-0 text-xs text-slate-500">{STATUS_LABELS[t.status]} · {timeAgo(t.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Shortcuts */}
            <Card className="p-5">
              <h2 className="mb-4 font-semibold text-slate-900 dark:text-white">Quick links</h2>
              <div className="space-y-2">
                {[
                  { to: "/documents", label: "My documents", icon: FileText },
                  { to: "/helpdesk", label: "HR helpdesk", icon: LifeBuoy },
                  { to: "/org-chart", label: "Org chart", icon: Network }
                ].map((l) => (
                  <Link key={l.to} to={l.to} className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/50">
                    <l.icon size={16} className="text-blue-600 dark:text-blue-300" /> {l.label}
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <ApplyLeaveModal open={applyOpen} onClose={() => setApplyOpen(false)} onApplied={load} types={types} balances={balances ?? []} />
    </div>
  );
}
