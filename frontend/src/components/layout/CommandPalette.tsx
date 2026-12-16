import { CornerDownLeft, LogOut, Moon, Search, Sun } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../hooks/redux";
import { logout } from "../../store/slices/authSlice";
import { toggleTheme } from "../../store/slices/themeSlice";
import { navigationGroups } from "./navigation";

interface Command {
  id: string;
  label: string;
  group: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  run: () => void;
}

/** Ctrl/Cmd+K quick switcher: jump to any page you can access, or run an action. */
export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const isDark = useAppSelector((state) => state.theme.mode) === "dark";

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const commands = useMemo<Command[]>(() => {
    const pages: Command[] = navigationGroups.flatMap((group) =>
      group.items
        .filter((item) => user?.role && item.roles.includes(user.role))
        .map((item) => ({
          id: item.path,
          label: item.label,
          group: group.title,
          icon: item.icon,
          run: () => navigate(item.path)
        }))
    );

    return [
      ...pages,
      {
        id: "theme",
        label: isDark ? "Switch to light mode" : "Switch to dark mode",
        group: "Actions",
        icon: isDark ? Sun : Moon,
        run: () => dispatch(toggleTheme())
      },
      {
        id: "logout",
        label: "Sign out",
        group: "Actions",
        icon: LogOut,
        run: () => {
          dispatch(logout());
          navigate("/login");
        }
      }
    ];
  }, [user, isDark, dispatch, navigate]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle
      ? commands.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(needle))
      : commands;
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  if (!open) return null;

  const choose = (command?: Command) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const onInputKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((c) => Math.min(results.length - 1, c + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(results[cursor]);
    }
  };

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[14vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-md" />

      <div className="relative w-full max-w-xl animate-pop overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-lift dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 dark:border-slate-800">
          <Search size={18} className="text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(0);
            }}
            onKeyDown={onInputKey}
            placeholder="Jump to a page or run an action..."
            className="h-14 w-full bg-transparent text-[15px] outline-none focus-visible:outline-none text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
          />
          <span className="kbd">Esc</span>
        </div>

        <ul ref={listRef} className="max-h-[48vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-slate-500">No matches for “{query}”.</li>
          )}
          {results.map((command, index) => {
            const Icon = command.icon;
            const header = command.group !== lastGroup;
            lastGroup = command.group;
            const active = index === cursor;

            return (
              <li key={command.id}>
                {header && (
                  <p className="px-3 pb-1 pt-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    {command.group}
                  </p>
                )}
                <button
                  type="button"
                  data-index={index}
                  onMouseMove={() => setCursor(index)}
                  onClick={() => choose(command)}
                  className={[
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors",
                    active
                      ? "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                      : "text-slate-700 dark:text-slate-300"
                  ].join(" ")}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>
                    <Icon size={16} strokeWidth={1.9} />
                  </span>
                  <span className="flex-1">{command.label}</span>
                  {active && <CornerDownLeft size={14} className="text-slate-400" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
          <span className="flex items-center gap-2">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> navigate
          </span>
          <span className="flex items-center gap-2">
            <span className="kbd">↵</span> open
          </span>
        </div>
      </div>
    </div>
  );
}
