import {
  Banknote,
  Clock,
  ExternalLink,
  Hourglass,
  Plus,
  Receipt,
  Wallet,
  XCircle
} from "lucide-react";
import { useState, type FormEvent } from "react";

import StepTimeline from "../components/approvals/StepTimeline";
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
import Tabs from "../components/ui/Tabs";
import Textarea from "../components/ui/Textarea";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import { useFetch } from "../hooks/useFetch";
import { cancelApproval } from "../services/approvalApi";
import {
  EXPENSE_CATEGORIES,
  createExpense,
  listExpenses,
  payExpense,
  uploadReceipt,
  type ExpenseCategory,
  type ExpenseClaim,
  type ExpenseStatus
} from "../services/expenseApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDate, fmtMoney } from "../utils/format";

const statusView: Record<ExpenseStatus, { variant: Parameters<typeof Badge>[0]["variant"]; label: string }> = {
  PENDING: { variant: "warning", label: "Pending approval" },
  APPROVED: { variant: "info", label: "Approved · awaiting payout" },
  PAID: { variant: "success", label: "Paid" },
  REJECTED: { variant: "danger", label: "Rejected" },
  CANCELLED: { variant: "neutral", label: "Cancelled" }
};

const categoryLabel = (c: ExpenseCategory) => c.charAt(0) + c.slice(1).toLowerCase();

const todayIso = () => new Date().toISOString().slice(0, 10);

/* ------------------------------ new claim ------------------------------ */

function NewClaimModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "TRAVEL" as ExpenseCategory,
    amount: "",
    expenseDate: todayIso(),
    description: ""
  });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setBusy(true);
      const claim = await createExpense({
        title: form.title.trim(),
        category: form.category,
        amount: Number(form.amount),
        expenseDate: form.expenseDate,
        description: form.description.trim() || undefined
      });

      if (file) {
        try {
          await uploadReceipt(claim.id, file);
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Claim submitted, but the receipt could not be uploaded."));
        }
      }

      toast.success("Expense claim submitted for approval");
      setForm({ title: "", category: "TRAVEL", amount: "", expenseDate: todayIso(), description: "" });
      setFile(null);
      onDone();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to submit the claim."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New expense claim" description="Claims from the last 90 days. Larger amounts need an extra HR approval.">
      <form onSubmit={submit} className="space-y-4">
        <Input label="What was it for?" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Cab to client office" required minLength={3} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Category" value={form.category} onChange={(e) => set("category", e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
          </Select>
          <Input label="Amount (₹)" type="number" min={1} max={1000000} step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} required />
        </div>
        <Input label="Date of expense" type="date" max={todayIso()} value={form.expenseDate} onChange={(e) => set("expenseDate", e.target.value)} required />
        <Textarea label="Details (optional)" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Receipt (optional image, max 5 MB)</label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100 dark:text-slate-300 dark:file:bg-blue-500/10 dark:file:text-blue-300"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Submit claim</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- pay modal ------------------------------ */

function PayModal({ claim, onClose, onDone }: { claim: ExpenseClaim | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!claim) return;
    try {
      setBusy(true);
      await payExpense(claim.id, reference.trim() || undefined);
      toast.success("Marked as paid. The employee has been notified.");
      setReference("");
      onDone();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to mark as paid."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(claim)}
      onClose={onClose}
      title="Record payout"
      description={claim ? `${fmtMoney(claim.amount)} to ${claim.employee.firstName} ${claim.employee.lastName}` : undefined}
    >
      <form onSubmit={submit} className="space-y-4">
        <Input label="Payment reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / transaction id" />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Mark as paid</Button>
        </div>
      </form>
    </Modal>
  );
}

/* --------------------------------- claim -------------------------------- */

function ClaimCard({
  claim,
  showEmployee,
  canPay,
  onPay,
  onCancel
}: {
  claim: ExpenseClaim;
  showEmployee: boolean;
  canPay: boolean;
  onPay: (claim: ExpenseClaim) => void;
  onCancel: (claim: ExpenseClaim) => void;
}) {
  const view = statusView[claim.status];
  const name = `${claim.employee.firstName} ${claim.employee.lastName}`;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          {showEmployee ? (
            <Avatar name={name} />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
              <Receipt size={17} />
            </span>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 dark:text-white">{claim.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {showEmployee && <>{name} · {claim.employee.employeeCode} · </>}
              {categoryLabel(claim.category)} · {fmtDate(claim.expenseDate)}
            </p>
            {claim.description && <p className="mt-1.5 max-w-xl text-sm text-slate-600 dark:text-slate-300">{claim.description}</p>}
          </div>
        </div>

        <div className="text-right">
          <p className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">{fmtMoney(claim.amount)}</p>
          <div className="mt-1.5"><Badge variant={view.variant}>{view.label}</Badge></div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        {claim.approval ? <StepTimeline steps={claim.approval.steps} /> : <span />}

        <div className="flex flex-wrap items-center gap-2">
          {claim.receiptUrl && (
            <a
              href={claim.receiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              <ExternalLink size={14} /> Receipt
            </a>
          )}
          {claim.status === "PAID" && claim.paidAt && (
            <span className="text-xs text-slate-500">
              Paid {fmtDate(claim.paidAt)}
              {claim.paidReference ? ` · ${claim.paidReference}` : ""}
            </span>
          )}
          {claim.canCancel && (
            <Button size="sm" variant="outline" onClick={() => onCancel(claim)}>
              <XCircle size={14} /> Cancel
            </Button>
          )}
          {canPay && claim.status === "APPROVED" && (
            <Button size="sm" onClick={() => onPay(claim)}>
              <Banknote size={14} /> Mark paid
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ---------------------------------- page --------------------------------- */

export default function Expenses() {
  const toast = useToast();
  const role = useAppSelector((s) => s.auth.user?.role);
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";

  const [tab, setTab] = useState<string>(isAdmin ? "all" : "mine");
  const [statusFilter, setStatusFilter] = useState<"" | ExpenseStatus>("");
  const [newOpen, setNewOpen] = useState(false);
  const [paying, setPaying] = useState<ExpenseClaim | null>(null);

  const scope = tab as "mine" | "team" | "all";
  const claims = useFetch(
    () => listExpenses(scope, statusFilter || undefined),
    `${scope}|${statusFilter}`,
    "Unable to load expense claims."
  );

  const tabs = [
    ...(isAdmin ? [{ id: "all", label: "All claims" }] : []),
    ...(isManager ? [{ id: "team", label: "Team" }] : []),
    { id: "mine", label: "My claims" }
  ];

  const summary = claims.data?.summary;
  const list = claims.data?.claims ?? [];

  const cancel = async (claim: ExpenseClaim) => {
    if (!claim.approval) return;
    try {
      await cancelApproval(claim.approval.id);
      toast.success("Claim cancelled");
      claims.reload();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to cancel the claim."));
    }
  };

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Reimbursements"
          title="Expenses"
          description="Claim business expenses, track approvals, and see when you are reimbursed."
          actions={
            <Button onClick={() => setNewOpen(true)}>
              <Plus size={16} /> New claim
            </Button>
          }
        />

        {(isAdmin || isManager) && summary && (
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Pending approval" value={summary.pending.count} icon={Clock} tone="amber" hint={fmtMoney(summary.pending.amount)} />
            <StatCard label="Awaiting payout" value={summary.awaitingPayout.count} icon={Hourglass} tone="brand" hint={fmtMoney(summary.awaitingPayout.amount)} />
            <StatCard label="Paid this month" value={summary.paidThisMonth.count} icon={Wallet} tone="emerald" hint={fmtMoney(summary.paidThisMonth.amount)} />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {tabs.length > 1 ? <Tabs tabs={tabs} value={tab} onChange={setTab} /> : <span />}
          <div className="mb-5 w-48">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {(Object.keys(statusView) as ExpenseStatus[]).map((s) => (
                <option key={s} value={s}>{statusView[s].label}</option>
              ))}
            </Select>
          </div>
        </div>

        {claims.loading ? (
          <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
        ) : claims.error ? (
          <Card className="p-8 text-center text-sm text-red-600">{claims.error}</Card>
        ) : list.length === 0 ? (
          <Card>
            <EmptyState
              icon={Receipt}
              title="No expense claims"
              description={tab === "mine" ? "Submit a claim and follow it through approval to payout." : "Nothing to show for this view yet."}
              action={tab === "mine" ? <Button onClick={() => setNewOpen(true)}><Plus size={16} /> New claim</Button> : undefined}
            />
          </Card>
        ) : (
          <div className="space-y-4">
            {list.map((claim) => (
              <ClaimCard
                key={claim.id}
                claim={claim}
                showEmployee={tab !== "mine"}
                canPay={isAdmin}
                onPay={setPaying}
                onCancel={(c) => void cancel(c)}
              />
            ))}
          </div>
        )}
      </div>

      <NewClaimModal open={newOpen} onClose={() => setNewOpen(false)} onDone={claims.reload} />
      <PayModal claim={paying} onClose={() => setPaying(null)} onDone={claims.reload} />
    </div>
  );
}
