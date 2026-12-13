"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/admin/actions";
import { Alert, btnPrimary, inputCls } from "./ui";

export type SettingField = { name: string; label: string; type?: "text" | "textarea" | "bool" | "image"; help?: string; heading?: string };

export function SettingForm({
  fields,
  values,
  action,
}: {
  fields: SettingField[];
  values: Record<string, unknown>;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid max-w-3xl gap-5">
      {fields.map((f) => [
        f.heading && (
          <h3 key={`${f.name}__heading`} className="mt-6 border-t border-line pt-6 text-lg font-semibold first:mt-0 first:border-0 first:pt-0">
            {f.heading}
          </h3>
        ),
        f.type === "bool" ? (
          <label key={f.name} className="flex items-start gap-3">
            <input type="checkbox" name={f.name} defaultChecked={Boolean(values[f.name])} className="mt-0.5 size-5 accent-syr-ink" />
            <span>
              <span className="text-sm font-medium">{f.label}</span>
              {f.help && <span className="block text-xs text-ink-soft">{f.help}</span>}
            </span>
          </label>
        ) : (
          <label key={f.name} className="text-sm font-medium">
            {f.label}
            {f.type === "textarea" ? (
              <textarea name={f.name} defaultValue={String(values[f.name] ?? "")} rows={6} className={inputCls} />
            ) : (
              <input name={f.name} defaultValue={String(values[f.name] ?? "")} className={inputCls} />
            )}
            {f.type === "image" && <input type="file" name={`${f.name}__file`} accept="image/jpeg,image/png,image/webp,image/avif" className="mt-2 text-sm font-normal" />}
            {f.help && <span className="mt-1 block text-xs font-normal text-ink-soft">{f.help}</span>}
          </label>
        ),
      ])}
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="ok">Сақталды.</Alert>}
      <div>
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Сақталуда…" : "Сақтау"}
        </button>
      </div>
    </form>
  );
}
