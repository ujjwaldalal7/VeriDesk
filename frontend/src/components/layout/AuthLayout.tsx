import { BadgeCheck, CalendarCheck2, Fingerprint, Workflow } from "lucide-react";
import type { ReactNode } from "react";

import Logo from "../ui/Logo";
import ThemeToggle from "../ui/ThemeToggle";

const points = [
  { icon: Fingerprint, title: "Verifiable documents", text: "Every letter and payslip carries a QR anyone can verify." },
  { icon: Workflow, title: "Approvals that flow", text: "Leave, expenses and exits reach the right people." },
  { icon: CalendarCheck2, title: "One workspace", text: "People, time, payroll and support under a single login." }
];

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export default function AuthLayout({ title, subtitle, children, footer, wide = false }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] dark:bg-slate-950">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="absolute -left-1/4 -top-1/4 h-[70%] w-[90%] animate-gradient rounded-full blur-3xl"
          style={{ background: "color-mix(in oklab, var(--brand) 60%, transparent)" }}
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-1/4 -right-1/4 h-[60%] w-[80%] animate-gradient rounded-full blur-3xl [animation-delay:-6s]"
          style={{ background: "color-mix(in oklab, var(--brand-2) 40%, transparent)" }}
        />
        <div aria-hidden="true" className="bg-grid absolute inset-0 opacity-60" />

        <div className="relative animate-fade-in">
          <Logo size="md" linkTo="/" onDark />
        </div>

        <div className="relative max-w-md">
          <h2 className="animate-fade-up font-display text-[2.6rem] font-bold leading-[1.08] tracking-tight">
            HR operations your team will actually enjoy.
          </h2>
          <p className="animate-fade-up mt-4 text-lg text-slate-300 [animation-delay:90ms]">
            From the first offer letter to the final clearance, with proof at every step.
          </p>

          <ul className="stagger mt-10 space-y-3">
            {points.map((point) => {
              const Icon = point.icon;
              return (
                <li
                  key={point.title}
                  className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md transition hover:border-white/25 hover:bg-white/10"
                >
                  <span className="icon-duo flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                    <Icon size={20} />
                  </span>
                  <div>
                    <p className="font-bold">{point.title}</p>
                    <p className="text-sm text-slate-300">{point.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs font-medium text-slate-400">
          <BadgeCheck size={14} /> Multi-tenant · role-based access · full audit trail
        </p>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col px-5 py-6 sm:px-10">
        <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(60%_50%_at_50%_40%,black,transparent)]" />

        <div className="relative flex items-center justify-between">
          <div className="lg:hidden">
            <Logo size="sm" linkTo="/" />
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center py-8">
          <div className={`w-full animate-fade-up ${wide ? "max-w-xl" : "max-w-md"}`}>
            <div className="rounded-3xl border border-slate-200/80 bg-white p-7 shadow-lift sm:p-9 dark:border-slate-800 dark:bg-slate-900">
              <h1 className="font-display text-[1.9rem] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>

              <div className="mt-8">{children}</div>
            </div>

            {footer && <div className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
