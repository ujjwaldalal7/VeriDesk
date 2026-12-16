import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";

import { fieldBase, fieldLabel } from "./fieldStyles";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export default function Input({ label, error, hint, className = "", id, type, ...props }: InputProps) {
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
      )}

      <div className="relative">
        <input
          id={id}
          type={isPassword && reveal ? "text" : type}
          {...props}
          aria-invalid={error ? true : undefined}
          className={[
            fieldBase,
            "h-11 px-3.5",
            isPassword ? "pr-11" : "",
            error ? "!border-red-500 focus:!ring-red-500/15" : "",
            className
          ].join(" ")}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700"
          >
            {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>

      {hint && !error && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] font-medium text-red-500">{error}</p>}
    </div>
  );
}
