import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle, btnPrimary } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { resources } from "@/lib/admin/resources";

export default async function ResourceList({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const res = resources[section];
  if (!res) notFound();
  const { supabase } = await requireStaff();
  const idCol = res.idColumn ?? "id";
  let q = supabase.from(res.table).select("*").order(res.order.column, { ascending: res.order.ascending }).limit(500);
  for (const [k, v] of Object.entries(res.fixed ?? {})) q = q.eq(k, v);
  const { data, error } = await q;
  const rows = (data ?? []) as Record<string, unknown>[];
  return (
    <>
      <PageTitle
        action={
          res.creatable ? (
            <Link href={`/admin/${section}/new`} className={btnPrimary}>
              Жаңа қосу
            </Link>
          ) : undefined
        }
      >
        {res.title}
      </PageTitle>
      {error && <p className="text-destructive">{error.message}</p>}
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-ink-soft">Әзірге жазба жоқ.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl ring-1 ring-line">
          <table className="w-full min-w-[36rem] bg-card text-left text-sm">
            <thead className="bg-paper-2">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Атауы</th>
                <th scope="col" className="px-4 py-3 font-medium">Күйі</th>
                <th scope="col" className="px-4 py-3 font-medium">Өзгертілді</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={String(r[idCol])}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/${section}/${encodeURIComponent(String(r[idCol]))}`} className="font-medium underline-offset-4 hover:underline">
                      {String(r[res.titleField] ?? "—")}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className={r.status === "published" ? "text-green" : "text-ink-soft"}>{r.status === "published" ? "Жарияланған" : "Жоба"}</span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">
                    {r.updated_at ? new Date(String(r.updated_at)).toLocaleString("kk-KZ", { timeZone: "Asia/Qyzylorda" }) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
