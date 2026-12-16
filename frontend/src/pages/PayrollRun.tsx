import { ArrowLeft, CheckCircle2, Download, FileText, Lock, Trash2, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Modal from "../components/ui/Modal";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import { useToast } from "../components/ui/Toast";
import { useFetch } from "../hooks/useFetch";
import {
  deletePayrollRun,
  downloadPayrollCsv,
  finalizePayrollRun,
  getPayrollRun,
  updatePayrollItem,
  type PayrollItem
} from "../services/payrollApi";
import { getApiErrorMessage } from "../utils/apiError";
import { MONTH_NAMES, fmtMoney } from "../utils/format";

const cellInput =
  "h-9 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

function ItemRow({
  runId,
  item,
  workingDays,
  editable,
  onSaved
}: {
  runId: string;
  item: PayrollItem;
  workingDays: number;
  editable: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [lop, setLop] = useState(String(Number(item.lopDays)));
  const [adjustment, setAdjustment] = useState(String(Number(item.adjustment)));
  const [note, setNote] = useState(item.adjustmentNote ?? "");

  const save = async (input: { lopDays?: number; adjustment?: number; adjustmentNote?: string }, rollback: () => void) => {
    try {
      await updatePayrollItem(runId, item.id, input);
      onSaved();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to save."));
      rollback();
    }
  };

  const name = `${item.employee.firstName} ${item.employee.lastName}`;
  const negative = Number(item.netSalary) < 0;

  return (
    <tr className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <Avatar name={name} size="sm" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">{name}</p>
            <p className="text-xs text-slate-500">{item.employee.employeeCode} · {item.employee.department}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(item.grossSalary)}</td>
      <td className="px-4 py-3.5 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(item.fixedDeductions)}</td>
      <td className="px-4 py-3.5 text-right">
        {editable ? (
          <input
            aria-label={`Loss of pay days for ${name}`}
            className={`${cellInput} w-20`}
            type="number"
            min={0}
            max={workingDays}
            step={0.5}
            value={lop}
            onChange={(e) => setLop(e.target.value)}
            onBlur={() => {
              const value = Number(lop);
              if (lop === "" || value === Number(item.lopDays)) return setLop(String(Number(item.lopDays)));
              void save({ lopDays: value }, () => setLop(String(Number(item.lopDays))));
            }}
          />
        ) : (
          <span className="text-sm tabular-nums">{Number(item.lopDays)}</span>
        )}
        {item.lopReason && <p className="mt-1 max-w-40 text-right text-[11px] leading-tight text-slate-500">{item.lopReason}</p>}
      </td>
      <td className="px-4 py-3.5 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">−{fmtMoney(item.lopDeduction)}</td>
      <td className="px-4 py-3.5 text-right">
        {editable ? (
          <div className="flex flex-col items-end gap-1.5">
            <input
              aria-label={`Adjustment for ${name}`}
              className={`${cellInput} w-28`}
              type="number"
              step="0.01"
              value={adjustment}
              onChange={(e) => setAdjustment(e.target.value)}
              onBlur={() => {
                const value = Number(adjustment);
                if (adjustment === "" || value === Number(item.adjustment)) return setAdjustment(String(Number(item.adjustment)));
                void save({ adjustment: value }, () => setAdjustment(String(Number(item.adjustment))));
              }}
            />
            {Number(adjustment) !== 0 && (
              <input
                aria-label={`Adjustment note for ${name}`}
                className={`${cellInput} w-40 text-left`}
                placeholder="Reason (e.g. bonus)"
                maxLength={120}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onBlur={() => {
                  if (note !== (item.adjustmentNote ?? "")) void save({ adjustmentNote: note }, () => setNote(item.adjustmentNote ?? ""));
                }}
              />
            )}
          </div>
        ) : (
          <div>
            <span className="text-sm tabular-nums">{Number(item.adjustment) === 0 ? "—" : fmtMoney(item.adjustment)}</span>
            {Number(item.adjustment) !== 0 && item.adjustmentNote && (
              <p className="text-[11px] text-slate-500">{item.adjustmentNote}</p>
            )}
          </div>
        )}
      </td>
      <td className={`px-4 py-3.5 text-right text-sm font-semibold tabular-nums ${negative ? "text-red-600" : "text-slate-900 dark:text-white"}`}>
        {fmtMoney(item.netSalary)}
        {negative && <p className="text-[11px] font-normal">Negative - fix before finalising</p>}
      </td>
    </tr>
  );
}

export default function PayrollRun() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const run = useFetch(() => getPayrollRun(id), id, "Unable to load this payroll run.");
  const [confirm, setConfirm] = useState<"finalize" | "discard" | null>(null);
  const [busy, setBusy] = useState(false);

  const data = run.data;
  const draft = data?.status === "DRAFT";
  const title = data ? `${MONTH_NAMES[data.month - 1]} ${data.year}` : "Payroll run";

  const finalize = async () => {
    try {
      setBusy(true);
      const result = await finalizePayrollRun(id);
      toast.success(result.message);
      setConfirm(null);
      run.reload();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to finalise payroll."));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    try {
      setBusy(true);
      await deletePayrollRun(id);
      toast.success("Draft discarded");
      navigate("/payroll");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to discard the draft."));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <Link to="/payroll" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
          <ArrowLeft size={15} /> All payroll runs
        </Link>

        <PageHeader
          eyebrow="Payroll run"
          title={title}
          description={data ? (draft ? "Draft. Review the figures, adjust where needed, then finalise." : "Finalised. Payslips have been issued.") : undefined}
          actions={
            data && (
              <>
                <Badge variant={draft ? "warning" : "success"}>{draft ? "Draft" : "Finalised"}</Badge>
                <Button
                  variant="outline"
                  onClick={() =>
                    void downloadPayrollCsv(id, `payroll-${data.year}-${String(data.month).padStart(2, "0")}.csv`).catch((e) =>
                      toast.error(getApiErrorMessage(e, "Unable to export."))
                    )
                  }
                >
                  <Download size={16} /> Export CSV
                </Button>
                {draft ? (
                  <>
                    <Button variant="outline" onClick={() => setConfirm("discard")}>
                      <Trash2 size={16} /> Discard
                    </Button>
                    <Button onClick={() => setConfirm("finalize")}>
                      <CheckCircle2 size={16} /> Finalise & issue payslips
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" onClick={() => navigate("/payslips")}>
                    <FileText size={16} /> Open payslips
                  </Button>
                )}
              </>
            )
          }
        />

        {run.loading ? (
          <Skeleton className="h-64 w-full" />
        ) : run.error || !data ? (
          <Card className="p-8 text-center text-sm text-red-600">{run.error ?? "Payroll run not found."}</Card>
        ) : (
          <>
            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Employees" value={data.items.length} icon={Users} tone="brand" />
              <StatCard label="Working days" value={data.workingDays} icon={CheckCircle2} tone="sky" hint="Weekdays minus holidays" />
              <StatCard label="Gross" value={fmtMoney(data.totalGross)} icon={Wallet} tone="violet" />
              <StatCard label="Net payable" value={fmtMoney(data.totalNet)} icon={Lock} tone="emerald" hint={`Deductions ${fmtMoney(data.totalDeductions)}`} />
            </div>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-left">
                  <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                    <tr>
                      {["Employee", "Gross", "Fixed deductions", "LOP days", "LOP deduction", "Adjustment", "Net pay"].map((h, i) => (
                        <th key={h} className={`px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${i > 0 ? "text-right" : ""}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.items.map((item) => (
                      <ItemRow key={item.id} runId={id} item={item} workingDays={data.workingDays} editable={draft} onSaved={run.reload} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>

      <Modal
        open={confirm === "finalize"}
        onClose={() => setConfirm(null)}
        title="Finalise payroll?"
        description={data ? `This creates ${data.items.length} payslip record(s) for ${title} and notifies each employee. The run becomes read-only.` : undefined}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>Not yet</Button>
          <Button loading={busy} onClick={() => void finalize()}>Finalise payroll</Button>
        </div>
      </Modal>

      <Modal open={confirm === "discard"} onClose={() => setConfirm(null)} title="Discard this draft?" description="The calculated figures and any edits will be removed. You can run payroll again for this month.">
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>Keep draft</Button>
          <Button variant="danger" loading={busy} onClick={() => void discard()}>Discard draft</Button>
        </div>
      </Modal>
    </div>
  );
}
