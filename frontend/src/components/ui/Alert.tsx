import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

type AlertTone = "error" | "warning" | "success" | "info";

const tones: Record<AlertTone, { icon: typeof Info; cls: string }> = {
  error: { icon: XCircle, cls: "border-rose-500/25 bg-rose-500/8 text-rose-700 dark:text-rose-300" },
  warning: { icon: AlertTriangle, cls: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300" },
  success: { icon: CheckCircle2, cls: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300" },
  info: { icon: Info, cls: "border-blue-500/25 bg-blue-500/8 text-blue-700 dark:text-blue-300" }
};

export default function Alert({ tone = "error", children }: { tone?: AlertTone; children: ReactNode }) {
  const { icon: Icon, cls } = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex animate-pop items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${cls}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
