import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  LifeBuoy,
  Mail,
  Network,
  Receipt,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Timer,
  UserSearch,
  WalletCards
} from "lucide-react";
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useReveal } from "../hooks/useReveal";
import Logo from "../components/ui/Logo";
import ThemeToggle from "../components/ui/ThemeToggle";

const modules = [
  "Recruitment",
  "Onboarding",
  "Leave",
  "Attendance",
  "Approvals",
  "Helpdesk",
  "Expenses",
  "Assets",
  "Payroll",
  "Payslips",
  "Documents",
  "Clearances",
  "Audit trail",
  "Org chart"
];

const lifecycle = [
  { label: "Recruit", text: "Candidates move through a hiring pipeline.", icon: UserSearch },
  { label: "Onboard", text: "A secure invite collects documents and details.", icon: Mail },
  { label: "Work", text: "Leave, attendance, tickets and approvals.", icon: Timer },
  { label: "Get paid", text: "Payroll runs create payslips and payouts.", icon: Banknote },
  { label: "Exit", text: "Department clearances and asset returns.", icon: ClipboardCheck },
  { label: "Verify", text: "Every letter stays provable with a QR code.", icon: ShieldCheck }
];

function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`reveal ${className}`} style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}

/** Layered product mock that floats in the hero. Purely decorative, so aria-hidden. */
function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[34rem]" aria-hidden="true">
      <div
        className="absolute -inset-10 animate-gradient rounded-[3rem] opacity-70 blur-3xl"
        style={{
          background:
            "radial-gradient(60% 60% at 30% 30%, color-mix(in oklab, var(--brand) 55%, transparent), transparent), radial-gradient(50% 50% at 80% 80%, color-mix(in oklab, var(--brand-2) 50%, transparent), transparent)"
        }}
      />

      <div className="relative rotate-[-1.5deg] overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-lift transition-transform duration-500 hover:rotate-0 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-3 rounded-lg bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-500 dark:bg-slate-800">
            veridesk / dashboard
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 p-5">
          {[
            ["Active people", "128", "from-blue-500 to-blue-700"],
            ["On leave", "7", "from-amber-400 to-orange-500"],
            ["Open tickets", "12", "from-emerald-400 to-emerald-600"]
          ].map(([label, value, tone]) => (
            <div key={label} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <span className={`mb-3 block h-1.5 w-8 rounded-full bg-gradient-to-r ${tone}`} />
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
              <p className="text-[11px] font-medium text-slate-500">{label}</p>
            </div>
          ))}
        </div>

        {/* mini bar chart */}
        <div className="mx-5 mb-4 rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Headcount, last 8 months</p>
          <div className="flex h-16 items-end gap-2">
            {[38, 46, 44, 58, 62, 60, 74, 86].map((h, i) => (
              <span
                key={i}
                className="flex-1 origin-bottom rounded-t-md bg-gradient-to-t from-blue-600 to-blue-400"
                style={{ height: `${h}%`, animation: `grow-bar 0.9s cubic-bezier(0.2,0.8,0.2,1) ${300 + i * 70}ms both`, opacity: 0.35 + i * 0.09 }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2 px-5 pb-5">
          {[
            ["Priya N. requested 2 days leave", "Pending", "bg-amber-500/12 text-amber-700"],
            ["Offer letter issued to Bob V.", "Verified", "bg-emerald-500/12 text-emerald-700"],
            ["Payslip query · ticket 214", "In progress", "bg-blue-500/12 text-blue-700"]
          ].map(([text, tag, cls]) => (
            <div key={text} className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-[13px] dark:border-slate-800">
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">{text}</span>
              <span className={`ml-3 shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{tag}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -bottom-7 -left-5 hidden animate-float items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 pr-5 shadow-lift sm:flex dark:border-slate-700 dark:bg-slate-900">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
          <BadgeCheck size={24} />
        </span>
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">Document verified</p>
          <p className="text-xs text-slate-500">Issued by Acme Technologies</p>
        </div>
      </div>

      <div className="absolute -right-4 -top-5 hidden animate-float-slow items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-lift sm:flex dark:border-slate-700 dark:bg-slate-900">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-500/70" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Payroll finalised</p>
      </div>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const [hash, setHash] = useState("");

  const handleVerify = (event: FormEvent) => {
    event.preventDefault();
    const value = hash.trim().split("/").pop();
    if (value) navigate(`/verify-doc/${value}`);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Nav */}
      <header className="glass sticky top-0 z-40 border-b border-slate-200/60 dark:border-white/5">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Logo size="sm" linkTo="/" />

          <nav className="hidden items-center gap-1 text-sm font-semibold text-slate-600 md:flex dark:text-slate-300">
            {[
              ["#features", "Features"],
              ["#lifecycle", "Lifecycle"],
              ["#verify", "Verify a document"]
            ].map(([href, label]) => (
              <a key={href} href={href} className="rounded-xl px-4 py-2 transition hover:bg-slate-900/5 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white">
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link to="/login" className="hidden rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition hover:text-slate-900 sm:block dark:text-slate-300 dark:hover:text-white">
              Sign in
            </Link>
            <Link
              to="/register"
              className="group inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.97] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              Get started <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div aria-hidden="true" className="dot-grid absolute inset-0 [mask-image:radial-gradient(70%_60%_at_50%_30%,black,transparent)]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-20 px-5 pb-28 pt-16 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:pt-24">
          <div>
            <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 py-1 pl-1.5 pr-4 text-xs font-bold text-blue-700 dark:text-blue-300">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
                <Sparkles size={12} />
              </span>
              One workspace for the whole employee lifecycle
            </span>

            <h1 className="animate-fade-up mt-7 font-display text-5xl font-extrabold leading-[1.02] tracking-[-0.035em] [animation-delay:80ms] sm:text-6xl lg:text-7xl">
              HR that runs itself,{" "}
              <span className="relative inline-block">
                <span className="text-gradient">with proof</span>
                <svg aria-hidden="true" viewBox="0 0 300 14" className="absolute -bottom-2 left-0 w-full text-blue-500/50" fill="none">
                  <path d="M3 9c60-8 140-8 294-2" stroke="currentColor" strokeWidth="4" strokeLinecap="round" pathLength="1" strokeDasharray="1" style={{ animation: "draw-line 1.1s 0.7s ease-out both" }} />
                </svg>
              </span>{" "}
              built in.
            </h1>

            <p className="animate-fade-up mt-7 max-w-xl text-lg leading-8 text-slate-600 [animation-delay:160ms] dark:text-slate-300">
              VeriDesk handles hiring, leave, attendance, support, expenses, payroll and exits in one place, and stamps
              every letter and payslip with a QR code that anyone can verify.
            </p>

            <div className="animate-fade-up mt-9 flex flex-col gap-3 [animation-delay:240ms] sm:flex-row">
              <Link
                to="/register"
                className="group inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-blue-500 to-blue-700 px-7 py-3.5 font-bold text-white shadow-glow ring-1 ring-inset ring-white/20 transition hover:brightness-110 active:scale-[0.97]"
              >
                Create your workspace
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-2xl border border-slate-300 bg-white/70 px-7 py-3.5 font-bold text-slate-800 backdrop-blur transition hover:bg-white active:scale-[0.97] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Sign in
              </Link>
            </div>

            <ul className="animate-fade-up mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-slate-500 [animation-delay:320ms] dark:text-slate-400">
              {["Role-based access", "Tenant isolation", "Full audit trail"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 size={16} className="text-emerald-500" /> {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-fade-up [animation-delay:200ms]">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* Marquee */}
      <section className="border-y border-slate-200/70 bg-white/60 py-5 dark:border-white/5 dark:bg-slate-900/40" aria-label="Modules">
        <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
          <div className="flex w-max animate-marquee gap-3">
            {[...modules, ...modules].map((name, i) => (
              <span
                key={i}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Features: bento grid */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-28 sm:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">Everything in one desk</p>
          <h2 className="mt-4 font-display text-4xl font-bold tracking-tight sm:text-5xl">Less tab-switching. More trust.</h2>
          <p className="mt-5 text-lg text-slate-600 dark:text-slate-300">
            Every module shares the same people, roles and audit trail, so nothing is re-entered and nothing gets lost.
          </p>
        </Reveal>

        <div className="mt-16 grid auto-rows-[minmax(11rem,auto)] gap-5 md:grid-cols-6">
          <Reveal className="md:col-span-4">
            <BentoCard
              icon={GitBranch}
              title="Approvals that route themselves"
              text="One configurable engine sends leave, attendance fixes and expense claims to the right manager, then HR when the amount or duration calls for it."
              accent
            >
              <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-bold">
                {["Employee", "Manager", "HR", "Paid"].map((step, i, arr) => (
                  <span key={step} className="flex items-center gap-2">
                    <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25">{step}</span>
                    {i < arr.length - 1 && <ArrowRight size={14} className="opacity-60" />}
                  </span>
                ))}
              </div>
            </BentoCard>
          </Reveal>

          <Reveal delay={80} className="md:col-span-2">
            <BentoCard icon={WalletCards} title="Payslips & letters" text="Branded PDFs, each with a QR code that proves it is real." />
          </Reveal>
          <Reveal delay={0} className="md:col-span-2">
            <BentoCard icon={CalendarDays} title="Leave & attendance" text="Balances, holidays, check-in and clock-out, team calendar." />
          </Reveal>
          <Reveal delay={80} className="md:col-span-2">
            <BentoCard icon={Banknote} title="One-click payroll" text="Loss-of-pay calculated from leave, reviewed, finalised, exported." />
          </Reveal>
          <Reveal delay={160} className="md:col-span-2">
            <BentoCard icon={LifeBuoy} title="HR helpdesk" text="Tickets with SLA timers, comments and a complete history." />
          </Reveal>
          <Reveal className="md:col-span-2">
            <BentoCard icon={Receipt} title="Expense claims" text="Receipts, approvals and payout tracking in one flow." />
          </Reveal>
          <Reveal delay={80} className="md:col-span-2">
            <BentoCard icon={Boxes} title="Asset tracking" text="Laptops and devices tied to people, blocked from exit until returned." />
          </Reveal>
          <Reveal delay={160} className="md:col-span-2">
            <BentoCard icon={Network} title="Org chart & analytics" text="Who reports to whom, and the trends behind headcount." />
          </Reveal>
        </div>
      </section>

      {/* Lifecycle */}
      <section id="lifecycle" className="scroll-mt-20 border-y border-slate-200/70 bg-white/60 py-28 dark:border-white/5 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">The journey</p>
            <h2 className="mt-4 font-display text-4xl font-bold tracking-tight sm:text-5xl">Hire to retire, end to end</h2>
            <p className="mt-5 text-lg text-slate-600 dark:text-slate-300">
              One connected flow from the first candidate to the last clearance, with a verifiable record at every milestone.
            </p>
          </Reveal>

          <ol className="relative mt-20 grid gap-8 sm:grid-cols-2 lg:grid-cols-6 lg:gap-4">
            <span aria-hidden="true" className="absolute left-[8%] right-[8%] top-7 hidden h-px bg-gradient-to-r from-transparent via-blue-500/40 to-transparent lg:block" />
            {lifecycle.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.label} delay={index * 90}>
                  <li className="group relative text-center">
                    <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-glow transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-6">
                      <span className="icon-duo"><Icon size={24} strokeWidth={1.8} /></span>
                      <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white font-mono text-[11px] font-bold text-blue-700 ring-2 ring-blue-600/30 dark:bg-slate-900 dark:text-blue-300">
                        {index + 1}
                      </span>
                    </span>
                    <p className="mt-5 font-display text-lg font-bold">{step.label}</p>
                    <p className="mx-auto mt-1.5 max-w-[14rem] text-[13px] leading-5 text-slate-500 dark:text-slate-400">{step.text}</p>
                  </li>
                </Reveal>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Verify */}
      <section id="verify" className="mx-auto max-w-5xl scroll-mt-20 px-5 py-28 sm:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-slate-950 p-8 text-white sm:p-14">
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-gradient"
              style={{
                background:
                  "radial-gradient(60% 80% at 100% 0%, color-mix(in oklab, var(--brand) 60%, transparent), transparent), radial-gradient(50% 70% at 0% 100%, color-mix(in oklab, var(--brand-2) 38%, transparent), transparent)"
              }}
            />
            <div aria-hidden="true" className="bg-grid absolute inset-0 opacity-50" />

            <div className="relative grid items-center gap-10 md:grid-cols-[1fr_auto]">
              <div>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                  <ScanSearch size={26} />
                </span>
                <h2 className="mt-6 font-display text-3xl font-bold tracking-tight sm:text-4xl">Got a VeriDesk document? Check it.</h2>
                <p className="mt-3 max-w-xl text-slate-300">
                  Paste the verification code printed under the QR on any letter or payslip. No login needed.
                </p>

                <form onSubmit={handleVerify} className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <input
                    value={hash}
                    onChange={(event) => setHash(event.target.value)}
                    placeholder="Paste verification code or link"
                    aria-label="Verification code or link"
                    className="h-13 flex-1 rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 font-mono text-sm text-white outline-none backdrop-blur transition placeholder:font-sans placeholder:text-slate-400 focus:border-white/40 focus:ring-4 focus:ring-white/10"
                  />
                  <button
                    type="submit"
                    className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-7 py-3.5 font-bold text-slate-900 transition hover:bg-slate-100 active:scale-[0.97]"
                  >
                    Verify <FileCheck2 size={18} className="transition-transform group-hover:scale-110" />
                  </button>
                </form>
              </div>

              <div aria-hidden="true" className="relative hidden h-44 w-44 md:block">
                <div className="absolute inset-0 animate-float rounded-3xl bg-white p-4 shadow-2xl">
                  <div className="grid h-full w-full grid-cols-7 grid-rows-7 gap-[3px]">
                    {Array.from({ length: 49 }).map((_, i) => (
                      <span key={i} className={`rounded-[2px] ${(i * 7 + (i % 5) * 3) % 3 === 0 ? "bg-transparent" : "bg-slate-900"}`} />
                    ))}
                  </div>
                  <span className="absolute inset-x-3 top-3 h-0.5 animate-[scan_2.4s_ease-in-out_infinite] rounded-full bg-emerald-500 shadow-[0_0_12px_2px_rgb(16_185_129/0.7)]" />
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Final CTA + footer */}
      <section className="mx-auto max-w-4xl px-5 pb-28 text-center sm:px-8">
        <Reveal>
          <h2 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Ready to run HR with receipts?</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-600 dark:text-slate-300">
            Spin up a workspace in a minute. Invite your people, and the rest follows.
          </p>
          <Link
            to="/register"
            className="group mt-9 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-blue-500 to-blue-700 px-8 py-4 font-bold text-white shadow-glow ring-1 ring-inset ring-white/20 transition hover:brightness-110 active:scale-[0.97]"
          >
            Create your workspace <ArrowUpRight size={18} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </Reveal>
      </section>

      <footer className="border-t border-slate-200/70 py-10 dark:border-white/5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-sm text-slate-500 sm:flex-row sm:px-8">
          <Logo size="sm" linkTo="/" />
          <p className="flex items-center gap-2">
            <ShieldCheck size={15} /> Built for teams that need HR they can prove.
          </p>
        </div>
      </footer>
    </div>
  );
}

function BentoCard({
  icon: Icon,
  title,
  text,
  accent = false,
  children
}: {
  icon: typeof GitBranch;
  title: string;
  text: string;
  accent?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={[
        "group relative h-full overflow-hidden rounded-3xl p-7 transition-all duration-300 hover:-translate-y-1",
        accent
          ? "bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-glow"
          : "border border-slate-200/80 bg-white shadow-soft hover:shadow-lift dark:border-slate-800 dark:bg-slate-900"
      ].join(" ")}
    >
      {accent && <span aria-hidden="true" className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />}
      <span
        className={`icon-duo relative flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${
          accent ? "bg-white/15 text-white ring-1 ring-white/25" : "bg-blue-500/10 text-blue-600 dark:text-blue-300"
        }`}
      >
        <Icon size={22} strokeWidth={1.8} />
      </span>
      <h3 className="relative mt-5 font-display text-xl font-bold tracking-tight">{title}</h3>
      <p className={`relative mt-2 text-[14.5px] leading-6 ${accent ? "text-white/80" : "text-slate-600 dark:text-slate-400"}`}>{text}</p>
      {children && <div className="relative">{children}</div>}
    </div>
  );
}
