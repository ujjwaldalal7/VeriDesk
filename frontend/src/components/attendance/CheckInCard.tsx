import { LogIn, LogOut, Timer, PartyPopper } from "lucide-react";
import { useEffect, useState } from "react";

import Button from "../ui/Button";
import Card from "../ui/Card";
import type { AttendanceDay } from "../../services/attendanceApi";

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "--:--";

const fmtHm = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;

interface Props {
  today: AttendanceDay | undefined;
  busy: boolean;
  onCheckIn: () => void;
  onCheckOut: () => void;
}

export default function CheckInCard({ today, busy, onCheckIn, onCheckOut }: Props) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const checkedIn = Boolean(today?.checkIn);
  const checkedOut = Boolean(today?.checkOut);
  const running =
    checkedIn && !checkedOut && today?.checkIn
      ? Math.max(0, Math.round((now.getTime() - new Date(today.checkIn).getTime()) / 60000))
      : (today?.workedMinutes ?? 0);

  const weekend = today?.status === "WEEKEND" || today?.status === "HOLIDAY";

  return (
    <Card className="relative overflow-hidden p-6">
      <div
        aria-hidden="true"
        className="absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
        style={{ background: "var(--brand)" }}
      />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <p className="mt-1 font-mono text-5xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </p>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <LogIn size={15} className="text-emerald-500" /> In <strong>{fmtTime(today?.checkIn ?? null)}</strong>
            </span>
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <LogOut size={15} className="text-rose-500" /> Out <strong>{fmtTime(today?.checkOut ?? null)}</strong>
            </span>
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Timer size={15} className="text-blue-500" /> <strong>{fmtHm(running)}</strong> worked
            </span>
          </div>
          {weekend && (
            <p className="mt-3 text-sm text-amber-600 dark:text-amber-400">
              {today?.holiday ? `Holiday: ${today.holiday}` : "It's the weekend."} You can still check in if you are working.
            </p>
          )}
        </div>

        {checkedOut ? (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 px-5 py-4 text-center text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <PartyPopper size={18} /> Done for today
          </div>
        ) : checkedIn ? (
          <Button size="lg" variant="danger" loading={busy} onClick={onCheckOut} className="min-w-44">
            <LogOut size={19} /> Check out
          </Button>
        ) : (
          <Button size="lg" loading={busy} onClick={onCheckIn} className="min-w-44">
            <LogIn size={19} /> Check in
          </Button>
        )}
      </div>
    </Card>
  );
}
