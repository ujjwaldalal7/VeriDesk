import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from "react";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
};

const styles: Record<ToastKind, { icon: typeof Info; tile: string; bar: string; title: string }> = {
  success: {
    icon: CheckCircle2,
    tile: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500",
    title: "Done"
  },
  error: {
    icon: XCircle,
    tile: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
    bar: "bg-rose-500",
    title: "Something went wrong"
  },
  info: {
    icon: Info,
    tile: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
    bar: "bg-blue-500",
    title: "Heads up"
  }
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, kind, message }].slice(-4));
    window.setTimeout(() => setItems((prev) => prev.filter((item) => item.id !== id)), 4500);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m)
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[200] flex w-[min(92vw,380px)] flex-col gap-3">
        {items.map((item) => {
          const { icon: Icon, tile, bar, title } = styles[item.kind];
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 pr-10 shadow-lift dark:border-slate-700 dark:bg-slate-900"
              style={{ animation: "toast-in 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) both" }}
            >
              <div className="flex items-start gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tile}`}>
                  <Icon size={19} />
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[13px] font-bold text-slate-900 dark:text-white">{title}</p>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{item.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Dismiss"
              >
                <X size={14} />
              </button>
              <span
                aria-hidden="true"
                className={`absolute bottom-0 left-0 h-[3px] w-full origin-left animate-toast-bar ${bar}`}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
