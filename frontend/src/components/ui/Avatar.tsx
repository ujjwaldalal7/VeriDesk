import { initialsOf } from "../../utils/format";

interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const palette = [
  "from-teal-500 to-emerald-600",
  "from-sky-500 to-indigo-600",
  "from-amber-400 to-orange-600",
  "from-rose-400 to-pink-600",
  "from-violet-500 to-fuchsia-600",
  "from-lime-500 to-green-600"
];

const sizes = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-16 w-16 text-lg"
};

export default function Avatar({ name, size = "md", className = "" }: AvatarProps) {
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold tracking-wide text-white",
        "shadow-soft ring-2 ring-white dark:ring-slate-900",
        palette[hash % palette.length],
        sizes[size],
        className
      ].join(" ")}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}
