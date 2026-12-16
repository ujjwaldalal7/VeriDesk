import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import Button from "../ui/Button";
import Card from "../ui/Card";
import { getLeaveCalendar, type CalendarLeave, type Holiday } from "../../services/leaveApi";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;

export default function LeaveCalendar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month0, setMonth0] = useState(now.getMonth());
  const [leaves, setLeaves] = useState<CalendarLeave[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  useEffect(() => {
    let cancelled = false;
    getLeaveCalendar(`${year}-${pad(month0 + 1)}`)
      .then((data) => {
        if (cancelled) return;
        setLeaves(data.leaves);
        setHolidays(data.holidays);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [year, month0]);

  const shift = (delta: number) => {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
  };

  const cells = useMemo(() => {
    const first = new Date(year, month0, 1);
    const offset = (first.getDay() + 6) % 7; // week starts Monday
    const total = new Date(year, month0 + 1, 0).getDate();
    const list: Array<number | null> = Array(offset).fill(null);
    for (let d = 1; d <= total; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [year, month0]);

  const holidayByDate = new Map(holidays.map((h) => [h.date, h.name]));
  const today = iso(now.getFullYear(), now.getMonth(), now.getDate());

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          {new Date(year, month0, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        </h3>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft size={18} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setYear(now.getFullYear());
              setMonth0(now.getMonth());
            }}
          >
            Today
          </Button>
          <Button variant="ghost" size="sm" onClick={() => shift(1)} aria-label="Next month">
            <ChevronRight size={18} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-slate-100 text-center text-xs font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-800">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((day, index) => {
          if (day === null) {
            return (
              <div
                key={`e${index}`}
                className="min-h-24 border-b border-r border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40"
              />
            );
          }

          const date = iso(year, month0, day);
          const weekend = index % 7 >= 5;
          const holiday = holidayByDate.get(date);
          const onLeave = leaves.filter((l) => l.startDate <= date && l.endDate >= date);

          return (
            <div
              key={date}
              className={[
                "min-h-24 border-b border-r border-slate-100 p-1.5 dark:border-slate-800",
                weekend ? "bg-slate-50/70 dark:bg-slate-900/40" : "",
                holiday ? "bg-amber-50/70 dark:bg-amber-500/5" : ""
              ].join(" ")}
            >
              <span
                className={[
                  "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                  date === today
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                ].join(" ")}
              >
                {day}
              </span>

              {holiday && (
                <p className="mt-0.5 truncate rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" title={holiday}>
                  {holiday}
                </p>
              )}

              <div className="mt-0.5 space-y-0.5">
                {onLeave.slice(0, 2).map((leave) => (
                  <p
                    key={leave.id}
                    title={`${leave.employeeName} · ${leave.type} (${leave.status.toLowerCase()})`}
                    className={[
                      "truncate rounded px-1 py-0.5 text-[10px] font-medium text-white",
                      leave.status === "PENDING" ? "opacity-60" : ""
                    ].join(" ")}
                    style={{ backgroundColor: leave.color }}
                  >
                    {leave.employeeName.split(" ")[0]} · {leave.code}
                  </p>
                ))}
                {onLeave.length > 2 && (
                  <p className="px-1 text-[10px] text-slate-500">+{onLeave.length - 2} more</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-4 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-amber-300" /> Holiday</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-indigo-500" /> Approved leave</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-indigo-500 opacity-50" /> Pending approval</span>
      </div>
    </Card>
  );
}
