import type { TextareaHTMLAttributes } from "react";

import { fieldBase, fieldLabel } from "./fieldStyles";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export default function Textarea({ label, error, className = "", id, rows = 4, ...props }: TextareaProps) {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        {...props}
        className={[fieldBase, "resize-y px-3.5 py-2.5", error ? "!border-red-500" : "", className].join(" ")}
      />
      {error && <p className="mt-1.5 text-[13px] font-medium text-red-500">{error}</p>}
    </div>
  );
}
