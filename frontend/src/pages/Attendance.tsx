import { Download, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import StepTimeline from "../components/approvals/StepTimeline";
import CheckInCard from "../components/attendance/CheckInCard";
import MonthGrid from "../components/attendance/MonthGrid";
import { statusStyle } from "../components/attendance/statusStyle";
import RegularizeModal from "../components/attendance/RegularizeModal";
import Avatar from "../components/ui/Avatar";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import StatusBadge from "../components/ui/StatusBadge";
import Tabs from "../components/ui/Tabs";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import {
  checkIn,
  checkOut,
  getAttendanceReport,
  getMyAttendance,
  getRegularizations,
  getTeamBoard,
  localDate,
  type MonthView,
  type RegularizationItem,
  type ReportRow,
  type TeamBoard
} from "../services/attendanceApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDate } from "../utils/format";

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";

export default function Attendance() {
  const toast = useToast();
  const role = useAppSelector((s) => s.auth.user?.role);
  const isStaff = role !== "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";

  const now = new Date();
  const [tab, setTab] = useState("mine");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [view, setView] = useState<MonthView | null>(null);
  const [hasProfile, setHasProfile] = useState(true);
  const [board, setBoard] = useState<TeamBoard | null>(null);
  const [regs, setRegs] = useState<RegularizationItem[]>([]);
  const [report, setReport] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [regDate, setRegDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const mine = await getMyAttendance(monthKey(year, month)).catch(() => null);
      setHasProfile(mine !== null);
      setView(mine);

      if (tab === "team") setBoard(await getTeamBoard(localDate()));
      if (tab === "requests") setRegs(await getRegularizations(isStaff && !mine ? "team" : "mine"));
      if (tab === "teamRequests") setRegs(await getRegularizations("team"));
      if (tab === "report") setReport((await getAttendanceReport(monthKey(year, month))).rows);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load attendance."));
    } finally {
      setLoading(false);
    }
  }, [year, month, tab, isStaff, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const shift = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  const mark = async (action: "in" | "out") => {
    try {
      setBusy(true);
      await (action === "in" ? checkIn() : checkOut());
      toast.success(action === "in" ? "Checked in. Have a great day!" : "Checked out. See you tomorrow!");
      await load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to record attendance."));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const header = ["Code", "Name", "Department", "Present", "Half days", "Leave", "Absent", "Incomplete", "Hours"];
    const lines = report.map((r) =>
      [r.employeeCode, r.name, r.department, r.present, r.halfDay, r.onLeave, r.absent, r.incomplete, r.workedHours]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${monthKey(year, month)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const todayRow = view?.days.find((d) => d.date === localDate());

  const tabs = [
    { id: "mine", label: "My attendance" },
    { id: "requests", label: "My corrections" },
    ...(isStaff
      ? [
          { id: "team", label: "Team today" },
          { id: "teamRequests", label: "Team corrections" },
          { id: "report", label: "Monthly report" }
        ]
      : [])
  ];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow="Work" title="Attendance" description="Check in, review your month and request corrections." />

        {hasProfile && (
          <div className="mb-6">
            <CheckInCard today={todayRow} busy={busy} onCheckIn={() => mark("in")} onCheckOut={() => mark("out")} />
          </div>
        )}

        <Tabs tabs={tabs} value={tab} onChange={setTab} />

        {loading && !view && tab === "mine" ? (
          <Skeleton className="h-64" />
        ) : tab === "mine" ? (
          view ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <StatCard label="Present" value={view.summary.present} icon={Users} tone="emerald" />
                <StatCard label="Half days" value={view.summary.halfDay} icon={Users} tone="sky" />
                <StatCard label="On leave" value={view.summary.onLeave} icon={Users} tone="violet" />
                <StatCard label="Absent" value={view.summary.absent} icon={Users} tone="rose" />
                <StatCard label="Hours worked" value={Math.round(view.summary.workedMinutes / 6) / 10} icon={Users} tone="brand" />
              </div>
              <MonthGrid year={view.year} month={view.month} days={view.days} onShift={shift} onPick={(d) => setRegDate(d.date)} />
            </div>
          ) : (
            <Card>
              <EmptyState icon={Users} title="No employee profile linked" description="Attendance is recorded against an employee profile. Use the team tabs to review your people." />
            </Card>
          )
        ) : tab === "team" ? (
          <Card className="overflow-hidden">
            {board && (
              <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 text-center dark:divide-slate-800 dark:border-slate-800">
                {[
                  ["Present", board.totals.present],
                  ["On leave", board.totals.onLeave],
                  ["Not in yet", board.totals.notIn]
                ].map(([label, value]) => (
                  <div key={label} className="py-4">
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
            )}
            {!board || board.rows.length === 0 ? (
              <EmptyState icon={Users} title="No active employees to show" />
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/40">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Employee</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">In</th>
                    <th className="px-5 py-3 font-semibold">Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {board.rows.map((row) => (
                    <tr key={row.employeeId}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={row.name} size="sm" />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-white">{row.name}</p>
                            <p className="text-xs text-slate-500">{row.department}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle[row.status].cls}`}>
                          {statusStyle[row.status].label || "—"}
                        </span>
                      </td>
                      <td className="px-5 py-3 tabular-nums">{fmtTime(row.checkIn)}</td>
                      <td className="px-5 py-3 tabular-nums">{fmtTime(row.checkOut)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        ) : tab === "report" ? (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                {new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => shift(-1)}>Prev</Button>
                <Button variant="outline" size="sm" onClick={() => shift(1)}>Next</Button>
                {isAdmin && (
                  <Button size="sm" onClick={exportCsv} disabled={report.length === 0}>
                    <Download size={15} /> CSV
                  </Button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/40">
                  <tr>
                    {["Employee", "Present", "Half", "Leave", "Absent", "Incomplete", "Hours"].map((h) => (
                      <th key={h} className="px-5 py-3 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.map((r) => (
                    <tr key={r.employeeCode}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{r.name}</p>
                        <p className="text-xs text-slate-500">{r.employeeCode} · {r.department}</p>
                      </td>
                      <td className="px-5 py-3">{r.present}</td>
                      <td className="px-5 py-3">{r.halfDay}</td>
                      <td className="px-5 py-3">{r.onLeave}</td>
                      <td className="px-5 py-3 font-medium text-red-600">{r.absent}</td>
                      <td className="px-5 py-3">{r.incomplete}</td>
                      <td className="px-5 py-3 tabular-nums">{r.workedHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.length === 0 && <EmptyState icon={Users} title="No data for this month" />}
            </div>
          </Card>
        ) : (
          <div className="space-y-3">
            {regs.length === 0 ? (
              <Card>
                <EmptyState icon={Users} title="No correction requests" description="Click a day in your month view to request a correction." />
              </Card>
            ) : (
              regs.map((r) => (
                <Card key={r.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {tab === "teamRequests" ? `${r.employee.firstName} ${r.employee.lastName} · ` : ""}
                        {fmtDate(r.date)}
                      </p>
                      <p className="text-sm text-slate-500">
                        {fmtTime(r.requestedCheckIn)} → {fmtTime(r.requestedCheckOut)} · “{r.reason}”
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  {r.approval && (
                    <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/40">
                      <StepTimeline steps={r.approval.steps} />
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>
        )}
      </div>

      <RegularizeModal date={regDate} onClose={() => setRegDate(null)} onDone={load} />
    </div>
  );
}
