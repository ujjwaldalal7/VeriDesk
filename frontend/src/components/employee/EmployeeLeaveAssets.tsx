import { Laptop } from "lucide-react";
import { Link } from "react-router-dom";

import Badge from "../ui/Badge";
import Card from "../ui/Card";
import Skeleton from "../ui/Skeleton";
import { useFetch } from "../../hooks/useFetch";
import { getEmployeeAssets } from "../../services/assetApi";
import { getEmployeeBalances, type LeaveBalance } from "../../services/leaveApi";
import { fmtDate } from "../../utils/format";

function BalanceTile({ balance }: { balance: LeaveBalance }) {
  const consumed = balance.allocated > 0 ? Math.min(100, ((balance.used + balance.pending) / balance.allocated) * 100) : 0;

  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: balance.color }} />
        {balance.name}
      </p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        {balance.available}
        <span className="ml-1 text-xs font-medium text-slate-400">/ {balance.allocated} left</span>
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full" style={{ width: `${consumed}%`, backgroundColor: balance.color }} />
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {balance.used} used{balance.pending > 0 ? ` · ${balance.pending} pending` : ""}
      </p>
    </Card>
  );
}

export function EmployeeLeaveBalances({ employeeId }: { employeeId: string }) {
  const balances = useFetch(() => getEmployeeBalances(employeeId), employeeId, "Unable to load leave balances.");

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
        Leave Balances{balances.data ? ` · ${balances.data.year}` : ""}
      </h2>

      {balances.loading ? (
        <Skeleton className="h-28 w-full" />
      ) : balances.error ? (
        <Card className="p-5 text-sm text-slate-500">{balances.error}</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {balances.data!.balances.map((balance) => (
            <BalanceTile key={balance.leaveTypeId} balance={balance} />
          ))}
        </div>
      )}
    </section>
  );
}

export function EmployeeAssets({ employeeId, exiting }: { employeeId: string; exiting: boolean }) {
  const assets = useFetch(() => getEmployeeAssets(employeeId), employeeId, "Unable to load assets.");

  const rows = assets.data ?? [];
  const holding = rows.filter((row) => !row.returnedAt);

  return (
    <section className="mt-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Assets</h2>
        {exiting && holding.length > 0 && <Badge variant="warning">{holding.length} to return before IT clearance</Badge>}
      </div>

      <Card className="p-5">
        {assets.loading ? (
          <Skeleton className="h-16 w-full" />
        ) : assets.error ? (
          <p className="text-sm text-slate-500">{assets.error}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No company assets have been issued to this employee.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                  <Laptop size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{row.asset.name}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono">{row.asset.tag}</span> · issued {fmtDate(row.assignedAt)}
                    {row.returnedAt ? ` · returned ${fmtDate(row.returnedAt)}` : ""}
                  </p>
                </div>
                <Badge variant={row.returnedAt ? "neutral" : "info"}>{row.returnedAt ? "Returned" : "With employee"}</Badge>
              </li>
            ))}
          </ul>
        )}

        {holding.length > 0 && (
          <p className="mt-4 text-xs text-slate-500">
            Returns are recorded in <Link to="/assets" className="font-medium text-blue-600 hover:underline dark:text-blue-400">Assets</Link>.
          </p>
        )}
      </Card>
    </section>
  );
}
