import { Check, Clock, Minus, X } from "lucide-react";

import type { ApprovalStep } from "../../services/approvalApi";
import { fmtDateTime, roleLabel } from "../../utils/format";

type StepLike = Pick<ApprovalStep, "order" | "approverRole" | "status" | "comment" | "actedAt"> & {
  actedBy?: ApprovalStep["actedBy"];
};

const style: Record<string, { cls: string; Icon: typeof Check }> = {
  APPROVED: { cls: "bg-emerald-500 text-white", Icon: Check },
  REJECTED: { cls: "bg-red-500 text-white", Icon: X },
  PENDING: { cls: "bg-amber-400 text-white ring-4 ring-amber-100 dark:ring-amber-500/20", Icon: Clock },
  WAITING: { cls: "bg-slate-200 text-slate-500 dark:bg-slate-700", Icon: Clock },
  SKIPPED: { cls: "bg-slate-200 text-slate-400 dark:bg-slate-800", Icon: Minus }
};

export default function StepTimeline({ steps }: { steps: StepLike[] }) {
  return (
    <ol className="flex flex-wrap items-start gap-x-2 gap-y-3">
      {steps.map((step, index) => {
        const { cls, Icon } = style[step.status] ?? style.WAITING!;
        return (
          <li key={step.order} className="flex items-start gap-2">
            <div className="flex flex-col items-center">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full ${cls}`}>
                <Icon size={14} strokeWidth={2.5} />
              </span>
            </div>
            <div className="max-w-44">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {roleLabel(step.approverRole)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {step.status === "PENDING"
                  ? "Awaiting decision"
                  : step.status === "APPROVED" || step.status === "REJECTED"
                    ? `${step.status === "APPROVED" ? "Approved" : "Rejected"}${
                        step.actedAt ? ` · ${fmtDateTime(step.actedAt)}` : ""
                      }`
                    : step.status === "SKIPPED"
                      ? "Not needed"
                      : "Up next"}
              </p>
              {step.comment && (
                <p className="mt-0.5 truncate text-[11px] italic text-slate-500" title={step.comment}>
                  “{step.comment}”
                </p>
              )}
            </div>
            {index < steps.length - 1 && (
              <span className="mx-1 mt-3 hidden h-px w-6 bg-slate-300 sm:block dark:bg-slate-700" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
