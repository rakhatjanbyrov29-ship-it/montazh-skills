import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputCls =
  "mt-1.5 block w-full rounded-lg border border-input bg-card px-3 py-2 text-[0.95rem] text-ink placeholder:text-ink-soft/70";
export const btnPrimary = "inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-syr-ink disabled:opacity-60";
export const btnGhost = "inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium ring-1 ring-line hover:bg-paper-2";
export const btnDanger = "inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium text-destructive ring-1 ring-destructive/40 hover:bg-destructive/10";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-paper-2 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-card p-8 ring-1 ring-line">
        <p className="text-sm text-ink-soft">Сыр жастары — әкімшілік панель</p>
        <h1 className="mt-1 mb-6 text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "ok" | "warn"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        tone === "error" && "border-destructive/40 bg-destructive/10",
        tone === "ok" && "border-green/40 bg-green/10",
        tone === "warn" && "border-facade/60 bg-facade/15",
      )}
    >
      {children}
    </p>
  );
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-bold">{children}</h1>
      {action}
    </div>
  );
}
