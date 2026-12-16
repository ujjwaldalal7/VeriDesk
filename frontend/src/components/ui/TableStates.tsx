import type { LucideIcon } from "lucide-react";

import EmptyState from "./EmptyState";

/** Shimmering placeholder rows to drop into a <tbody> while data loads. */
export function TableLoadingRows({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, row) => (
        <tr key={row} aria-hidden="true">
          {Array.from({ length: cols }).map((__, col) => (
            <td key={col} className="px-5 py-4">
              <div
                className="skeleton h-3.5"
                style={{ width: `${55 + ((row * 11 + col * 17) % 40)}%`, marginLeft: col === cols - 1 ? "auto" : undefined }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** A full-width empty state row for a <tbody>. */
export function TableEmptyRow({
  cols,
  icon,
  title,
  description
}: {
  cols: number;
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <tr>
      <td colSpan={cols}>
        <EmptyState icon={icon} title={title} description={description} />
      </td>
    </tr>
  );
}
