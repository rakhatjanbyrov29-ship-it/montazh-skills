import { setApplicationStatus } from "../../actions";
import { StatusSelect } from "@/components/admin/status-select";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";

const kinds: Record<string, string> = { head: "Басшыға", feedback: "Кері байланыс", consult: "Кеңес" };
const statuses = [
  { value: "new", label: "Жаңа" },
  { value: "in_progress", label: "Қаралуда" },
  { value: "done", label: "Жауап берілді" },
  { value: "spam", label: "Спам" },
];

export default async function Applications() {
  const { supabase } = await requireStaff();
  const { data } = await supabase.from("applications").select("*").order("created_at", { ascending: false }).limit(300);
  const rows = data ?? [];
  return (
    <>
      <PageTitle>Өтініштер</PageTitle>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-ink-soft">Әзірге өтініш жоқ.</p>
      ) : (
        <ul className="grid gap-4">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl bg-card p-5 ring-1 ring-line">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{r.full_name}</p>
                  <p className="text-sm text-ink-soft">
                    {kinds[r.kind] ?? r.kind}, {new Date(r.created_at).toLocaleString("kk-KZ", { timeZone: "Asia/Qyzylorda" })}
                    {r.district_id ? `, ${r.district_id}` : ""}
                  </p>
                  <p className="mt-1 text-sm">
                    {r.phone && <a href={`tel:${r.phone}`} className="underline">{r.phone}</a>} {r.email && <a href={`mailto:${r.email}`} className="underline">{r.email}</a>}
                  </p>
                </div>
                <StatusSelect value={r.status} options={statuses} action={setApplicationStatus.bind(null, r.id)} />
              </div>
              <p className="mt-3 whitespace-pre-line">{r.message}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
