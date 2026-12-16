import { Laptop, Receipt } from "lucide-react";
import { Link } from "react-router-dom";

import Badge from "../ui/Badge";
import Card from "../ui/Card";
import Skeleton from "../ui/Skeleton";
import { useFetch } from "../../hooks/useFetch";
import { getMyAssets } from "../../services/assetApi";
import { listExpenses, type ExpenseStatus } from "../../services/expenseApi";
import { fmtDate, fmtMoney } from "../../utils/format";

const expenseBadge: Record<ExpenseStatus, { variant: Parameters<typeof Badge>[0]["variant"]; label: string }> = {
  PENDING: { variant: "warning", label: "Pending" },
  APPROVED: { variant: "info", label: "Approved" },
  PAID: { variant: "success", label: "Paid" },
  REJECTED: { variant: "danger", label: "Rejected" },
  CANCELLED: { variant: "neutral", label: "Cancelled" }
};

export function MyAssetsCard() {
  const assets = useFetch(getMyAssets, "my-assets", "Unable to load your assets.");
  const holding = (assets.data ?? []).filter((row) => !row.returnedAt);

  return (
    <Card className="p-5">
      <h2 className="mb-4 font-semibold text-slate-900 dark:text-white">My assets</h2>
      {assets.loading ? (
        <Skeleton className="h-16 w-full" />
      ) : assets.error ? (
        <p className="py-6 text-center text-sm text-slate-400">{assets.error}</p>
      ) : holding.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No company equipment is assigned to you.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {holding.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                <Laptop size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{row.asset.name}</p>
                <p className="text-xs text-slate-500">
                  <span className="font-mono">{row.asset.tag}</span> · since {fmtDate(row.assignedAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function MyExpensesCard() {
  const claims = useFetch(() => listExpenses("mine"), "my-expenses", "Unable to load your expenses.");
  const recent = (claims.data?.claims ?? []).slice(0, 4);

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold text-slate-900 dark:text-white">My expenses</h2>
        <Link to="/expenses" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Claim an expense</Link>
      </div>
      {claims.loading ? (
        <Skeleton className="h-16 w-full" />
      ) : claims.error ? (
        <p className="py-6 text-center text-sm text-slate-400">{claims.error}</p>
      ) : recent.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No claims yet. Submit receipts to get reimbursed.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {recent.map((claim) => (
            <li key={claim.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                <Receipt size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{claim.title}</p>
                <p className="text-xs text-slate-500">{fmtMoney(claim.amount)} · {fmtDate(claim.expenseDate)}</p>
              </div>
              <Badge variant={expenseBadge[claim.status].variant}>{expenseBadge[claim.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
