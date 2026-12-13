import Link from "next/link";
import { PageTitle, btnPrimary } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";

export default async function PagesList() {
  const { supabase } = await requireStaff();
  const { data } = await supabase.from("pages").select("id, slug, title_kz, status, updated_at").order("updated_at", { ascending: false });
  const rows = data ?? [];
  return (
    <>
      <PageTitle
        action={
          <Link href="/admin/pages/new" className={btnPrimary}>
            Жаңа бет
          </Link>
        }
      >
        Сайт парақшалары
      </PageTitle>
      <p className="mb-6 max-w-2xl text-sm text-ink-soft">Конструктормен жасалған беттер сайтта /kz/p/сілтеме-атауы мекенжайында ашылады.</p>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-ink-soft">Әзірге бет жоқ.</p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-line">
              <Link href={`/admin/pages/${r.id}`} className="font-medium hover:underline">
                {r.title_kz}
              </Link>
              <span className="text-sm text-ink-soft">
                /p/{r.slug} {r.status === "published" ? "(жарияланған)" : "(жоба)"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
