import { ArrowRight, Banknote, CalendarClock, Plus, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Input from "../components/ui/Input";
import Modal from "../components/ui/Modal";
import PageHeader from "../components/ui/PageHeader";
import Select from "../components/ui/Select";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { useFetch } from "../hooks/useFetch";
import { createPayrollRun, listPayrollRuns } from "../services/payrollApi";
import { getApiErrorMessage } from "../utils/apiError";
import { MONTH_NAMES, fmtMoney } from "../utils/format";

function RunPayrollModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setBusy(true);
      const run = await createPayrollRun(month, year);
      toast.success(`Draft created for ${MONTH_NAMES[month - 1]} ${year}`);
      onClose();
      navigate(`/payroll/${run.id}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to start payroll."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Run payroll" description="Calculates a draft from each employee's salary structure, unpaid leave and joining or exit dates. Nothing is issued until you finalise.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index + 1}>{name}</option>
            ))}
          </Select>
          <Input label="Year" type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} required />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Calculate draft</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Payroll() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const runs = useFetch(listPayrollRuns, "runs", "Unable to load payroll runs.");
  const list = runs.data ?? [];

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Finance"
          title="Payroll"
          description="Run monthly payroll, review loss of pay and adjustments, then finalise to issue payslips."
          actions={
            <Button onClick={() => setOpen(true)}>
              <Plus size={16} /> Run payroll
            </Button>
          }
        />

        <Card className="mb-6 flex flex-wrap items-start gap-4 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
            <Banknote size={19} />
          </span>
          <div className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">How a run is calculated</p>
            <p className="mt-1">
              Net pay = gross (basic + HRA + allowances) − fixed deductions − loss of pay + adjustment. Loss of pay covers
              approved unpaid leave and working days outside an employee&apos;s joining or last working day, at gross ÷ working days per
              day. Employees who already have a payslip for the month are skipped.
            </p>
          </div>
        </Card>

        <Card className="overflow-hidden">
          {runs.loading ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : runs.error ? (
            <p className="p-8 text-center text-sm text-red-600">{runs.error}</p>
          ) : list.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payroll runs yet"
              description="Start with the current month. You can edit loss of pay and add one-off adjustments before finalising."
              action={<Button onClick={() => setOpen(true)}><Plus size={16} /> Run payroll</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                  <tr>
                    {["Period", "Status", "Employees", "Gross", "Deductions", "Net pay", ""].map((h, i) => (
                      <th key={i} className={`px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${i >= 3 && i <= 5 ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.map((run) => (
                    <tr key={run.id} className="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30" onClick={() => navigate(`/payroll/${run.id}`)}>
                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{MONTH_NAMES[run.month - 1]} {run.year}</p>
                        <p className="flex items-center gap-1 text-xs text-slate-500"><CalendarClock size={12} /> {run.workingDays} working days</p>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={run.status === "FINALIZED" ? "success" : "warning"}>
                          {run.status === "FINALIZED" ? "Finalised" : "Draft"}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700 dark:text-slate-200">{run.employees}</td>
                      <td className="px-5 py-4 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(run.totalGross)}</td>
                      <td className="px-5 py-4 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(run.totalDeductions)}</td>
                      <td className="px-5 py-4 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{fmtMoney(run.totalNet)}</td>
                      <td className="px-5 py-4 text-right text-slate-400"><ArrowRight size={16} className="inline" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <RunPayrollModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
