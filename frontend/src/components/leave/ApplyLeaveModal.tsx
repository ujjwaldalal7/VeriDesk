import { useEffect, useState, type FormEvent } from "react";

import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import Textarea from "../ui/Textarea";
import { useToast } from "../ui/Toast";
import {
  applyForLeave,
  previewLeaveDays,
  type LeaveBalance,
  type LeaveType
} from "../../services/leaveApi";
import { getApiErrorMessage } from "../../utils/apiError";

interface Props {
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
  types: LeaveType[];
  balances: LeaveBalance[];
}

const today = () => new Date().toISOString().slice(0, 10);

export default function ApplyLeaveModal({ open, onClose, onApplied, types, balances }: Props) {
  const toast = useToast();
  const active = types.filter((t) => t.isActive);

  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState(today());
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedId = leaveTypeId || active[0]?.id || "";
  const selected = active.find((t) => t.id === selectedId);
  const balance = balances.find((b) => b.leaveTypeId === selectedId);
  const sameDay = startDate === endDate;

  useEffect(() => {
    if (!open || !startDate || !endDate) return;
    let cancelled = false;
    previewLeaveDays({ startDate, endDate, halfDay: halfDay && sameDay })
      .then((d) => {
        if (cancelled) return;
        setDays(d);
        setPreviewError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setDays(null);
        setPreviewError(getApiErrorMessage(e, "Invalid dates"));
      });
    return () => {
      cancelled = true;
    };
  }, [open, startDate, endDate, halfDay, sameDay]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setBusy(true);
      await applyForLeave({
        leaveTypeId: selectedId,
        startDate,
        endDate,
        halfDay: halfDay && sameDay,
        reason: reason.trim() || undefined
      });
      toast.success("Leave request submitted for approval");
      setReason("");
      onApplied();
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to submit leave request."));
    } finally {
      setBusy(false);
    }
  };

  const overBalance =
    selected && !selected.isUnlimited && balance && days !== null && days > balance.available;

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Apply for leave" description="Your request goes to the approvers set up by your organisation." size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Select label="Leave type" value={selectedId} onChange={(e) => setLeaveTypeId(e.target.value)}>
          {active.map((t) => {
            const b = balances.find((x) => x.leaveTypeId === t.id);
            return (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.isUnlimited ? " (unpaid)" : b ? ` — ${b.available} left` : ""}
              </option>
            );
          })}
        </Select>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="From"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (e.target.value > endDate) setEndDate(e.target.value);
            }}
            required
          />
          <Input
            label="To"
            type="date"
            min={startDate}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </div>

        {sameDay && (
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={halfDay}
              onChange={(e) => setHalfDay(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            />
            Half day
          </label>
        )}

        <div
          className={[
            "rounded-xl px-4 py-3 text-sm",
            previewError || overBalance
              ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300"
              : "bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200"
          ].join(" ")}
        >
          {previewError ? (
            previewError
          ) : days === null ? (
            "Calculating…"
          ) : days === 0 ? (
            "Those dates are all weekends or holidays."
          ) : (
            <>
              <strong>{days}</strong> working day{days === 1 ? "" : "s"} (weekends and holidays excluded)
              {overBalance && balance ? ` — only ${balance.available} available.` : ""}
            </>
          )}
        </div>

        <Textarea
          label="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
        />

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!days || Boolean(previewError) || Boolean(overBalance)}>
            Submit request
          </Button>
        </div>
      </form>
    </Modal>
  );
}
