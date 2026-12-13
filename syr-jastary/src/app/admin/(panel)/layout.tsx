import Link from "next/link";
import { signOut } from "../actions";
import { AdminNav } from "@/components/admin/nav";
import { requireStaff } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";

const roleLabel = { editor: "Редактор", admin: "Әкімші", owner: "Иесі" };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  return (
    <div className="min-h-svh bg-paper lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="border-b border-line bg-sidebar lg:sticky lg:top-0 lg:h-svh lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <Link href="/kz" className="font-display text-lg font-semibold">
            Сыр жастары
          </Link>
          <span className="rounded-full bg-paper-2 px-2.5 py-1 text-xs">{roleLabel[staff.role]}</span>
        </div>
        <AdminNav />
        <div className="border-t border-line px-5 py-4 text-sm">
          <p className="truncate text-ink-soft" title={staff.email}>
            {staff.email}
          </p>
          <form action={signOut}>
            <button className="mt-2 underline">Шығу</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-12">{children}</main>
    </div>
  );
}
