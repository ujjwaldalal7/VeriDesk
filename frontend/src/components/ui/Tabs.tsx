import { useEffect, useRef } from "react";

interface Tab {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: Tab[];
  value: string;
  onChange: (id: string) => void;
}

/** Segmented tabs with a sliding highlight that follows the active tab. */
export default function Tabs({ tabs, value, onChange }: TabsProps) {
  const track = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const place = () => {
      const active = track.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      const bar = indicator.current;
      if (!active || !bar) return;
      bar.style.width = `${active.offsetWidth}px`;
      bar.style.transform = `translateX(${active.offsetLeft}px)`;
      bar.style.opacity = "1";
    };

    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [value, tabs]);

  return (
    <div
      ref={track}
      role="tablist"
      className="relative mb-6 inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200/70 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
    >
      <span
        ref={indicator}
        aria-hidden="true"
        className="absolute bottom-1 left-0 top-1 rounded-xl bg-white opacity-0 shadow-soft transition-all duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)] dark:bg-slate-700"
      />

      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={[
              "relative z-10 flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors",
              active
                ? "text-slate-900 dark:text-white"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            ].join(" ")}
          >
            {tab.label}
            {typeof tab.count === "number" && tab.count > 0 && (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
