import { useState, type FormEvent } from "react";

import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import Textarea from "../ui/Textarea";
import { useToast } from "../ui/Toast";
import { requestRegularization } from "../../services/attendanceApi";
import { getApiErrorMessage } from "../../utils/apiError";
import { fmtDate } from "../../utils/format";

interface Props {
  date: string | null;
  onClose: () => void;
  onDone: () => void;
}

export default function RegularizeModal({ date, onClose, onDone }: Props) {
  const toast = useToast();
  const [inTime, setInTime] = useState("09:30");
  const [outTime, setOutTime] = useState("18:00");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!date) return;
    try {
      setBusy(true);
      await requestRegularization({
        date,
        checkIn: new Date(`${date}T${inTime}`).toISOString(),
        checkOut: new Date(`${date}T${outTime}`).toISOString(),
        reason
      });
      toast.success("Correction request sent for approval");
      setReason("");
      onDone();
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to submit request."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(date)}
      onClose={() => !busy && onClose()}
      title="Request attendance correction"
      description={date ? fmtDate(date) : undefined}
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Check-in" type="time" value={inTime} onChange={(e) => setInTime(e.target.value)} required />
          <Input label="Check-out" type="time" value={outTime} onChange={(e) => setOutTime(e.target.value)} required />
        </div>
        <Textarea
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Forgot to check out after client visit"
          minLength={5}
          required
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Send for approval
          </Button>
        </div>
      </form>
    </Modal>
  );
}
