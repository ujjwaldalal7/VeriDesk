import { LogoMark } from "./Logo";

/** Small ring spinner that inherits the current text colour. */
export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role="status"
      aria-label="Loading"
      className={`animate-orbit ${className}`}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Three bouncing dots, for inline "working" states. */
export function LoaderDots({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} role="status" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-current"
          style={{ animation: "dots-bounce 1s ease-in-out infinite", animationDelay: `${i * 140}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * Branded loader: the logo mark inside an orbiting ring.
 * `fullscreen` centres it over the viewport (route loading, session check).
 */
export function PageLoader({
  label = "Loading",
  fullscreen = false
}: {
  label?: string;
  fullscreen?: boolean;
}) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center gap-5",
        fullscreen ? "min-h-screen" : "min-h-[55vh]"
      ].join(" ")}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 rounded-full border-2 border-blue-600/15" />
        <span className="absolute inset-0 animate-orbit rounded-full border-2 border-transparent border-t-blue-600" />
        <span className="absolute -inset-2 animate-ping-soft rounded-full border border-blue-600/20" />
        <LogoMark size={38} />
      </div>
      <p className="flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
        {label}
        <LoaderDots />
      </p>
    </div>
  );
}

/** Thin progress bar that sweeps across the top on every route change. */
export function TopProgress({ routeKey }: { routeKey: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] h-0.5" aria-hidden="true">
      <div
        key={routeKey}
        className="top-progress h-full origin-left rounded-r-full"
        style={{ background: "linear-gradient(90deg, var(--brand), var(--brand-2))" }}
      />
    </div>
  );
}

/** Placeholder rows for a table while data loads. */
export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800" aria-hidden="true">
      {Array.from({ length: rows }).map((_, row) => (
        <div key={row} className="flex items-center gap-4 px-5 py-4">
          <div className="skeleton h-9 w-9 shrink-0 !rounded-full" />
          {Array.from({ length: cols - 1 }).map((__, col) => (
            <div
              key={col}
              className="skeleton h-3.5 flex-1"
              style={{ maxWidth: `${60 + ((row * 7 + col * 13) % 40)}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
