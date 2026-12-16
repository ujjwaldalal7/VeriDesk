import { ChevronDown } from "lucide-react";
import type { SelectHTMLAttributes } from "react";

import { fieldBase, fieldLabel } from "./fieldStyles";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export default function Select({ label, id, children, className = "", ...props }: SelectProps) {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
      )}

      <div className="relative">
        <select
          id={id}
          {...props}
          className={[fieldBase, "h-11 cursor-pointer appearance-none pl-3.5 pr-10", className].join(" ")}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />
      </div>
    </div>
  );
}
