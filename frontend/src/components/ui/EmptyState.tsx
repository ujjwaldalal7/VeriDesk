import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {/* layered illustration: stacked sheets behind a floating icon */}
      <div className="relative mb-6 h-28 w-36 select-none" aria-hidden="true">
        <span className="absolute left-3 top-4 h-20 w-28 rotate-[-8deg] rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60" />
        <span className="absolute left-5 top-3 h-20 w-28 rotate-[5deg] rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-700 dark:bg-slate-800" />
        <span className="animate-float absolute left-1/2 top-2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-glow">
          <span className="icon-duo">
            <Icon size={28} strokeWidth={1.7} />
          </span>
        </span>
        <span className="absolute right-1 top-3 h-2 w-2 animate-ping-soft rounded-full bg-blue-500/60" />
        <span className="absolute bottom-3 left-0 h-1.5 w-1.5 rounded-full bg-blue-400/60" />
      </div>

      <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
