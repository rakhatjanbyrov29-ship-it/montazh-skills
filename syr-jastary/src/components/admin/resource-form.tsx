"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/app/admin/actions";
import type { Field } from "@/lib/admin/resources";
import { Alert, btnPrimary, inputCls } from "./ui";

function toLocalInput(iso: unknown) {
  if (!iso) return "";
  // Қызылорда уақыты (UTC+5) бойынша datetime-local мәні
  const d = new Date(String(iso));
  const shifted = new Date(d.getTime() + 5 * 3600 * 1000);
  return shifted.toISOString().slice(0, 16);
}

function ImageField({ f, value }: { f: Field; value: string }) {
  const [url, setUrl] = useState(value);
  return (
    <div className="grid gap-2">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-32 w-auto rounded-lg object-cover ring-1 ring-line" />
      )}
      <input name={f.name} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… немесе /img/…" className={inputCls} aria-label={`${f.label}: сілтеме`} />
      <input name={`${f.name}__file`} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="text-sm" aria-label={`${f.label}: файл жүктеу`} />
    </div>
  );
}

export function ResourceForm({
  fields,
  row,
  action,
}: {
  fields: Field[];
  row: Record<string, unknown>;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid max-w-3xl gap-5">
      {fields.map((f) => {
        const v = row[f.name];
        const id = `f-${f.name}`;
        const label = (
          <span className="text-sm font-medium">
            {f.label}
            {f.required && <span className="text-destructive"> *</span>}
          </span>
        );
        if (f.type === "bool") {
          return (
            <label key={f.name} className="flex items-center gap-3">
              <input type="checkbox" name={f.name} defaultChecked={Boolean(v)} className="size-5 accent-syr-ink" />
              {label}
            </label>
          );
        }
        return (
          <div key={f.name}>
            <label htmlFor={id}>{label}</label>
            {f.type === "textarea" ? (
              <textarea id={id} name={f.name} defaultValue={String(v ?? "")} rows={f.name.startsWith("body") ? 12 : 4} required={f.required} className={inputCls} />
            ) : f.type === "select" ? (
              <select id={id} name={f.name} defaultValue={String(v ?? "")} required={f.required} className={inputCls}>
                {!f.required && <option value="">—</option>}
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "image" ? (
              <div id={id}>
                <ImageField f={f} value={String(v ?? "")} />
              </div>
            ) : (
              <input
                id={id}
                name={f.name}
                required={f.required}
                type={f.type === "number" ? "number" : f.type === "datetime" ? "datetime-local" : f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                step={f.type === "number" ? "any" : undefined}
                defaultValue={f.type === "datetime" ? toLocalInput(v) : String(v ?? "")}
                pattern={f.type === "slug" ? "[a-z0-9-]+" : undefined}
                className={inputCls}
              />
            )}
            {f.help && <p className="mt-1 text-xs text-ink-soft">{f.help}</p>}
          </div>
        );
      })}
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="ok">Сақталды. Сайтта бір минут ішінде жаңарады.</Alert>}
      <div>
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Сақталуда…" : "Сақтау"}
        </button>
      </div>
    </form>
  );
}
