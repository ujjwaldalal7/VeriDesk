import { Link } from "react-router-dom";

interface LogoProps {
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg";
  linkTo?: string;
  logoUrl?: string | null;
  name?: string;
  /** Force light text, for use on dark backgrounds. */
  onDark?: boolean;
}

/**
 * The VeriDesk mark (public/brand/veridesk-mark.png). It sits on a soft white
 * tile so the navy document stays legible on dark sidebars and in dark mode.
 */
export function LogoMark({ size = 32, bare = false }: { size?: number; bare?: boolean }) {
  const pad = Math.max(3, Math.round(size * 0.12));

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center justify-center",
        bare ? "" : "rounded-[28%] bg-white shadow-soft ring-1 ring-slate-900/5"
      ].join(" ")}
      style={{ width: size, height: size, padding: bare ? 0 : pad }}
      aria-hidden="true"
    >
      <img
        src="/brand/veridesk-mark.png"
        alt=""
        draggable={false}
        className="h-full w-full select-none object-contain"
      />
    </span>
  );
}

export default function Logo({
  variant = "full",
  size = "md",
  linkTo = "/dashboard",
  logoUrl,
  name = "VeriDesk",
  onDark = false
}: LogoProps) {
  const markSize = { sm: 32, md: 38, lg: 48 }[size];
  const textSize = { sm: "text-[1.15rem]", md: "text-xl", lg: "text-2xl" }[size];
  const imgH = { sm: "h-8", md: "h-10", lg: "h-14" }[size];
  const ink = onDark ? "text-white" : "text-slate-900 dark:text-white";

  const content = logoUrl ? (
    <span className="inline-flex items-center gap-2.5">
      <img src={logoUrl} alt={name} className={`${imgH} max-w-36 rounded-lg object-contain`} />
      {variant === "full" && (
        <span className={`max-w-36 truncate font-display text-sm font-bold ${ink}`}>{name}</span>
      )}
    </span>
  ) : (
    <span className="group inline-flex items-center gap-2.5">
      <span className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
        <LogoMark size={markSize} />
      </span>
      {variant === "full" && (
        <span className={`font-display ${textSize} font-bold tracking-tight ${ink}`}>
          {name === "VeriDesk" ? (
            <>
              Veri<span className={onDark ? "text-blue-400" : "text-blue-600"}>Desk</span>
            </>
          ) : (
            name
          )}
        </span>
      )}
    </span>
  );

  if (!linkTo) return content;

  return (
    <Link to={linkTo} aria-label={name} className="inline-flex items-center">
      {content}
    </Link>
  );
}
