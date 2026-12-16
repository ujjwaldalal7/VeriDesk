import type { DayStatus } from "../../services/attendanceApi";

export const statusStyle: Record<DayStatus, { label: string; cls: string }> = {
  PRESENT: { label: "Present", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200" },
  HALF_DAY: { label: "Half day", cls: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200" },
  INCOMPLETE: { label: "Incomplete", cls: "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200" },
  CHECKED_IN: { label: "Working", cls: "bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200" },
  ABSENT: { label: "Absent", cls: "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200" },
  ON_LEAVE: { label: "Leave", cls: "bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200" },
  HOLIDAY: { label: "Holiday", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" },
  WEEKEND: { label: "Weekend", cls: "bg-slate-100 text-slate-400 dark:bg-slate-800/60 dark:text-slate-500" },
  NOT_MARKED: { label: "Not marked", cls: "bg-slate-50 text-slate-500 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:ring-slate-700" },
  NA: { label: "", cls: "bg-transparent text-slate-300 dark:text-slate-700" }
};
