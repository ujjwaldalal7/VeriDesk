import {
  CalendarDays,
  Cake,
  FileCheck2,
  GitBranch,
  Laptop,
  LifeBuoy,
  PartyPopper,
  Receipt,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
  Wallet
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";

import BarList from "../components/charts/BarList";
import TrendChart from "../components/charts/TrendChart";
import Avatar from "../components/ui/Avatar";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import { useToast } from "../components/ui/Toast";
import { useFetch } from "../hooks/useFetch";
import { useAppSelector } from "../hooks/redux";
import { getAnalyticsOverview, type AnalyticsOverview } from "../services/analyticsApi";
import { getDashboardStats } from "../services/dashboardApi";
import { STAGES } from "../services/recruitmentApi";
import type { DashboardStats } from "../types/dashboard";
import { MONTH_NAMES, fmtDate, fmtMoney, friendlyName } from "../utils/format";

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

const monthLabel = (key: string, long = false) =>
  new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", long ? { month: "long", year: "numeric" } : { month: "short" });

function SectionCard({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export default function Dashboard() {
  const toast = useToast();
  const user = useAppSelector((s) => s.auth.user);
  const tenant = useAppSelector((s) => s.tenant.current);

  const overview = useFetch(
    async () => ({
      overview: await getAnalyticsOverview(),
      legacy: await getDashboardStats().then((r) => r.data).catch(() => null)
    }),
    "dashboard",
    "Unable to load dashboard."
  );
  const data: AnalyticsOverview | null = overview.data?.overview ?? null;
  const stats: DashboardStats | null = overview.data?.legacy ?? null;
  const loading = overview.loading;
  const load = overview.reload;
  const loadError = overview.error;

  const reportedError = useRef<string | null>(null);
  useEffect(() => {
    if (loadError && reportedError.current !== loadError) {
      reportedError.current = loadError;
      toast.error(loadError);
    }
  }, [loadError, toast]);

  const isTeam = data?.scope === "team";
  const name = friendlyName(user?.email);
  const funnel = data?.recruitment
    ? STAGES.filter((s) => s.id !== "REJECTED").map((s) => ({ label: s.label, value: data.recruitment!.funnel[s.id] ?? 0 }))
    : [];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow={tenant?.name}
          title={`${greeting()}, ${name}`}
          description={isTeam ? "Here is how your team is doing today." : "Here is what's happening across your organisation."}
          actions={
            <Button variant="outline" onClick={load} loading={loading}>
              {!loading && <RefreshCw size={16} />} Refresh
            </Button>
          }
        />

        {!data ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label={isTeam ? "Team size" : "Headcount"} value={data.headcount.total} icon={Users} tone="brand" hint={`${data.headcount.active} active`} />
              <StatCard label="In today" value={data.today.present} icon={UserCheck} tone="emerald" hint={`${data.today.onLeave.length} on leave`} />
              <Link to="/approvals" className="block">
                <StatCard label="Pending approvals" value={data.leave.pendingApprovals} icon={GitBranch} tone="amber" hint="Leave, attendance & expenses" />
              </Link>
              {data.helpdesk ? (
                <Link to="/helpdesk" className="block">
                  <StatCard label="Open tickets" value={data.helpdesk.open} icon={LifeBuoy} tone="violet" hint={data.helpdesk.breached ? `${data.helpdesk.breached} past SLA` : "All within SLA"} />
                </Link>
              ) : (
                <StatCard label="Attrition (12 mo)" value={`${data.headcount.attritionPct}%`} icon={Users} tone="rose" />
              )}
            </div>

            {data.operations && (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Link to="/assets" className="block">
                  <StatCard label="Assets issued" value={data.operations.assets.assigned} icon={Laptop} tone="sky" hint={`${data.operations.assets.available} available · ${data.operations.assets.inRepair} in repair`} />
                </Link>
                <Link to="/expenses" className="block">
                  <StatCard label="Expenses to pay" value={data.operations.expenses.awaitingPayoutCount} icon={Receipt} tone="amber" hint={fmtMoney(data.operations.expenses.awaitingPayoutAmount)} />
                </Link>
                <Link to="/payroll" className="block sm:col-span-2">
                  <StatCard
                    label="Last payroll"
                    value={data.operations.lastPayroll ? fmtMoney(data.operations.lastPayroll.totalNet) : "Not run yet"}
                    icon={Wallet}
                    tone="emerald"
                    hint={data.operations.lastPayroll ? `${MONTH_NAMES[data.operations.lastPayroll.month - 1]} ${data.operations.lastPayroll.year} · net payable` : "Run payroll to issue payslips"}
                  />
                </Link>
              </div>
            )}

            {/* Trend + today */}
            <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <SectionCard
                title="Headcount, last 12 months"
                subtitle={`Attrition ${data.headcount.attritionPct}% · ${data.headcount.leaversLast12} left in the period`}
              >
                <TrendChart
                  valueLabel="Headcount"
                  data={data.headcount.trend.map((t) => ({
                    label: monthLabel(t.month),
                    title: monthLabel(t.month, true),
                    value: t.headcount,
                    detail: `${t.joiners} joined · ${t.leavers} left`
                  }))}
                />
              </SectionCard>

              <SectionCard title="Today" subtitle={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}>
                <div className="space-y-5 text-sm">
                  <div>
                    <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      <CalendarDays size={14} /> On leave
                    </p>
                    {data.today.onLeave.length === 0 ? (
                      <p className="text-slate-500">Everyone is in.</p>
                    ) : (
                      <ul className="space-y-2">
                        {data.today.onLeave.slice(0, 4).map((p) => (
                          <li key={p.id} className="flex items-center gap-2.5">
                            <Avatar name={p.name} size="sm" /> <span className="flex-1 truncate">{p.name}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{p.code}</span>
                          </li>
                        ))}
                        {data.today.onLeave.length > 4 && <li className="text-xs text-slate-500">+{data.today.onLeave.length - 4} more</li>}
                      </ul>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      <UserPlus size={14} /> New & upcoming joiners
                    </p>
                    {[...data.today.newJoiners, ...data.today.upcomingJoiners].length === 0 ? (
                      <p className="text-slate-500">No recent joiners.</p>
                    ) : (
                      <ul className="space-y-2">
                        {[...data.today.upcomingJoiners, ...data.today.newJoiners].slice(0, 3).map((p) => (
                          <li key={p.id} className="flex items-center gap-2.5">
                            <Avatar name={p.name} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{p.name}</span>
                              <span className="block truncate text-xs text-slate-500">{p.designation}</span>
                            </span>
                            <span className="text-xs text-slate-500">{fmtDate(p.joiningDate)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {data.today.anniversaries.length > 0 && (
                    <div>
                      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        <PartyPopper size={14} /> Work anniversaries this month
                      </p>
                      <ul className="space-y-1.5">
                        {data.today.anniversaries.slice(0, 3).map((p) => (
                          <li key={p.id} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                            <Cake size={14} className="text-pink-500" /> {p.name}
                            <span className="ml-auto text-xs text-slate-500">{p.years} yr{p.years > 1 ? "s" : ""} · {p.day}th</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>

            {/* Distribution row */}
            <div className={`grid gap-6 ${data.recruitment ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
              <SectionCard title="People by department" subtitle="Current headcount">
                <BarList items={data.headcount.byDepartment.map((d) => ({ label: d.department, value: d.count }))} />
              </SectionCard>

              <SectionCard title="Leave taken this year" subtitle="Approved days by type">
                <BarList
                  unit=" d"
                  items={data.leave.byType.map((l) => ({ label: l.name, value: l.days, color: l.color }))}
                  emptyText="No approved leave yet"
                />
              </SectionCard>

              {data.recruitment && (
                <SectionCard
                  title="Hiring funnel"
                  subtitle={`${data.recruitment.openJobs} open job${data.recruitment.openJobs === 1 ? "" : "s"}`}
                  action={<Link to="/recruitment" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Open pipeline</Link>}
                >
                  <BarList items={funnel} tone="sequential" emptyText="No candidates yet" />
                </SectionCard>
              )}
            </div>

            {/* Documents & clearances */}
            {stats && (
              <SectionCard
                title="Documents & offboarding"
                subtitle="Verifiable documents issued and clearance progress"
                action={<Link to="/documents" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">View documents</Link>}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Documents issued", value: stats.documents.total, icon: FileCheck2 },
                    { label: "Valid", value: stats.documents.valid, icon: FileCheck2 },
                    { label: "Revoked", value: stats.documents.revoked, icon: FileCheck2 },
                    { label: "Clearances pending", value: stats.clearances.pending, icon: GitBranch }
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/40">
                      <item.icon size={20} className="text-blue-600 dark:text-blue-300" />
                      <div>
                        <p className="text-xl font-bold text-slate-900 dark:text-white">{item.value}</p>
                        <p className="text-xs text-slate-500">{item.label}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
