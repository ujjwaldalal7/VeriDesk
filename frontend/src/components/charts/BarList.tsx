interface BarItem {
  label: string;
  value: number;
  /** Optional identity colour (e.g. a leave type's own colour). */
  color?: string;
  hint?: string;
}

interface BarListProps {
  items: BarItem[];
  unit?: string;
  /** "brand" uses the tenant colour; "sequential" darkens by rank. */
  tone?: "brand" | "sequential";
  emptyText?: string;
}

/**
 * Horizontal bars with the value labelled directly on every row, so nothing
 * relies on colour alone. 4px rounded data end anchored to the baseline.
 */
export default function BarList({ items, unit = "", tone = "brand", emptyText = "No data yet" }: BarListProps) {
  const max = Math.max(1, ...items.map((i) => i.value));

  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-400">{emptyText}</p>;
  }

  return (
    <ul className="space-y-3.5">
      {items.map((item, index) => {
        const pct = (item.value / max) * 100;
        const opacity = tone === "sequential" ? 0.35 + (0.65 * (items.length - index)) / items.length : 1;

        return (
          <li key={item.label} title={item.hint ?? `${item.label}: ${item.value}${unit}`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
                {item.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />}
                <span className="truncate">{item.label}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.value}
                {unit}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-2 rounded-r-[4px] rounded-l-full transition-all duration-500"
                style={{
                  width: `${Math.max(pct, item.value > 0 ? 3 : 0)}%`,
                  backgroundColor: item.color ?? "var(--brand)",
                  opacity
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
