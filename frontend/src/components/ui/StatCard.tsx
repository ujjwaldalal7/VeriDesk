import type { LucideIcon } from "lucide-react";

import { useCountUp } from "../../hooks/useCountUp";
import Card from "./Card";

interface StatCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  hint?: string;
  tone?: "brand" | "emerald" | "amber" | "rose" | "violet" | "sky";
}

const tones = {
  brand: "from-blue-500 to-blue-700 shadow-glow",
  emerald: "from-emerald-400 to-emerald-600 shadow-[0_10px_24px_-10px_rgb(16_185_129/0.7)]",
  amber: "from-amber-400 to-orange-500 shadow-[0_10px_24px_-10px_rgb(245_158_11/0.7)]",
  rose: "from-rose-400 to-rose-600 shadow-[0_10px_24px_-10px_rgb(244_63_94/0.7)]",
  violet: "from-violet-400 to-violet-600 shadow-[0_10px_24px_-10px_rgb(139_92_246/0.7)]",
  sky: "from-sky-400 to-sky-600 shadow-[0_10px_24px_-10px_rgb(14_165_233/0.7)]"
};

const glows = {
  brand: "bg-blue-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  sky: "bg-sky-500"
};

export default function StatCard({ label, value, icon: Icon, hint, tone = "brand" }: StatCardProps) {
  const counted = useCountUp(typeof value === "number" ? value : 0);

  return (
    <Card interactive className="group relative overflow-hidden p-5">
      <span
        aria-hidden="true"
        className={`absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-[0.08] blur-2xl transition-opacity duration-500 group-hover:opacity-20 ${glows[tone]}`}
      />

      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 truncate font-display text-[1.9rem] font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-white">
            {typeof value === "number" ? counted : value}
          </p>
          {hint && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>

        <div
          className={`icon-duo flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${tones[tone]}`}
        >
          <Icon size={20} strokeWidth={1.9} />
        </div>
      </div>
    </Card>
  );
}
