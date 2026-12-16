import { ChevronLeft, ChevronRight } from "lucide-react";

import Button from "../ui/Button";
import Card from "../ui/Card";
import type { AttendanceDay } from "../../services/attendanceApi";
import { statusStyle } from "./statusStyle";

interface Props {
  year: number;
  month: number; // 1-12
  days: AttendanceDay[];
  onShift: (delta: number) => void;
  onPick?: (day: AttendanceDay) => void;
}

export default function MonthGrid({ year, month, days, onShift, onPick }: Props) {
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const cells: Array<AttendanceDay | null> = [...Array(offset).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          {new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        </h3>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => onShift(-1)} aria-label="Previous month">
            <ChevronLeft size={18} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onShift(1)} aria-label="Next month">
            <ChevronRight size={18} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 p-4">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
            {d}
          </div>
        ))}

        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const style = statusStyle[day.status];
          const clickable = onPick && ["INCOMPLETE", "ABSENT", "HALF_DAY"].includes(day.status);
          return (
            <button
              key={day.date}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onPick?.(day)}
              title={day.holiday ?? style.label}
              className={[
                "flex aspect-square min-h-14 flex-col items-center justify-center rounded-xl text-xs transition",
                style.cls,
                clickable ? "cursor-pointer hover:ring-2 hover:ring-blue-400" : "cursor-default"
              ].join(" ")}
            >
              <span className="text-sm font-bold">{Number(day.date.slice(8))}</span>
              <span className="mt-0.5 hidden text-[10px] font-medium sm:block">{style.label}</span>
            </button>
          );
        })}
      </div>

      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
        Tip: click an absent, half-day or incomplete day to request a correction.
      </p>
    </Card>
  );
}
