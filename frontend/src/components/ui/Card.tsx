import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export default function Card({
  children,
  className = "",
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      {...props}
      className={[
        "rounded-2xl border border-slate-200/70 bg-white shadow-soft",
        "dark:border-slate-800 dark:bg-slate-900",
        interactive
          ? "transition-all duration-300 ease-out hover:-translate-y-1 hover:border-blue-300/60 hover:shadow-lift dark:hover:border-blue-500/30"
          : "",
        className
      ].join(" ")}
    >
      {children}
    </div>
  );
}
