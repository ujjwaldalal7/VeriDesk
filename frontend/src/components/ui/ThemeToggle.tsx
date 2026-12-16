import { Moon, Sun } from "lucide-react";

import { useAppDispatch, useAppSelector } from "../../hooks/redux";
import { toggleTheme } from "../../store/slices/themeSlice";

export default function ThemeToggle() {
  const dispatch = useAppDispatch();
  const isDark = useAppSelector((state) => state.theme.mode) === "dark";

  return (
    <button
      type="button"
      onClick={() => dispatch(toggleTheme())}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="relative inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
    >
      <Sun
        size={18}
        className={`absolute transition-all duration-500 ${isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"}`}
      />
      <Moon
        size={18}
        className={`absolute transition-all duration-500 ${isDark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"}`}
      />
    </button>
  );
}
