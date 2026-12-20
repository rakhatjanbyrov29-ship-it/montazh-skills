"use client";

import { useTransition } from "react";

export function StatusSelect({ value, options, action, label = "Күйі" }: { value: string; options: { value: string; label: string }[]; action: (s: string) => Promise<void>; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={label}
      defaultValue={value}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        start(() => action(v));
      }}
      className="rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
