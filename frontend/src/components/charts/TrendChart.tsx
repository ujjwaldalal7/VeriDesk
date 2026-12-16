import { useEffect, useMemo, useRef, useState } from "react";

export interface TrendPoint {
  label: string; // axis label, e.g. "Jan"
  title: string; // tooltip heading, e.g. "January 2026"
  value: number;
  detail?: string; // extra tooltip line
}

interface TrendChartProps {
  data: TrendPoint[];
  height?: number;
  valueLabel: string;
}

const PAD = { top: 14, right: 16, bottom: 28, left: 36 };

/**
 * Single-series area/line chart in the tenant brand colour.
 * Thin 2px line, recessive grid, crosshair + tooltip on hover, and an
 * accessible text summary for screen readers.
 */
export default function TrendChart({ data, height = 240, valueLabel }: TrendChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth || 600));
    observer.observe(el);
    setWidth(el.clientWidth || 600);
    return () => observer.disconnect();
  }, []);

  const { points, ticks, max } = useMemo(() => {
    const top = Math.max(1, ...data.map((d) => d.value));
    const niceMax = top <= 4 ? 4 : Math.ceil(top / 4) * 4;
    const innerW = Math.max(10, width - PAD.left - PAD.right);
    const innerH = height - PAD.top - PAD.bottom;

    const pts = data.map((d, i) => ({
      x: PAD.left + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW),
      y: PAD.top + innerH - (d.value / niceMax) * innerH
    }));

    const tickValues = [0, 1, 2, 3, 4].map((n) => (niceMax / 4) * n);
    return { points: pts, ticks: tickValues, max: niceMax };
  }, [data, width, height]);

  if (data.length === 0) return null;

  const baseY = height - PAD.bottom;
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1]!.x},${baseY} L${points[0]!.x},${baseY} Z`;
  const active = hover === null ? null : data[hover]!;
  const activePoint = hover === null ? null : points[hover]!;

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left + PAD.left;
    let nearest = 0;
    let best = Infinity;
    points.forEach((p, i) => {
      const distance = Math.abs(p.x - x);
      if (distance < best) {
        best = distance;
        nearest = i;
      }
    });
    setHover(nearest);
  };

  const gradientId = "trend-fill";

  return (
    <div ref={wrapRef} className="relative">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${valueLabel} over time: ${data.map((d) => `${d.title} ${d.value}`).join(", ")}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--brand)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((t) => {
          const y = PAD.top + (height - PAD.top - PAD.bottom) * (1 - t / max);
          return (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {data.map((d, i) =>
          i % Math.ceil(data.length / 8) === 0 || i === data.length - 1 ? (
            <text key={d.title} x={points[i]!.x} y={height - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">
              {d.label}
            </text>
          ) : null
        )}

        {activePoint && (
          <g pointerEvents="none">
            <line x1={activePoint.x} x2={activePoint.x} y1={PAD.top} y2={baseY} className="stroke-slate-300 dark:stroke-slate-600" strokeDasharray="3 3" />
            <circle cx={activePoint.x} cy={activePoint.y} r={5} fill="var(--brand)" className="stroke-white dark:stroke-slate-900" strokeWidth={2} />
          </g>
        )}

        <rect
          x={PAD.left}
          y={PAD.top}
          width={Math.max(0, width - PAD.left - PAD.right)}
          height={height - PAD.top - PAD.bottom}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      {active && activePoint && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lift dark:border-slate-700 dark:bg-slate-800"
          style={{
            left: Math.min(Math.max(activePoint.x, 70), width - 70),
            top: Math.max(0, activePoint.y - 64)
          }}
        >
          <p className="font-semibold text-slate-900 dark:text-white">{active.title}</p>
          <p className="text-slate-600 dark:text-slate-300">
            {valueLabel}: <strong>{active.value}</strong>
          </p>
          {active.detail && <p className="text-slate-500">{active.detail}</p>}
        </div>
      )}
    </div>
  );
}
