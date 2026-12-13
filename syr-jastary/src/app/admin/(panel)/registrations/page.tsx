import { setRegistrationStatus } from "../../actions";
import { StatusSelect } from "@/components/admin/status-select";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";

const statuses = [
  { value: "new", label: "Жаңа" },
  { value: "confirmed", label: "Расталды" },
  { value: "cancelled", label: "Бас тартылды" },
];

export default async function Registrations() {
  const { supabase } = await requireStaff();
  const { data } = await supabase
    .from("event_registrations")
    .select("*, events(title_kz, starts_at)")
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as (Record<string, string | number | null> & { events: { title_kz: string } | null })[];
  return (
    <>
      <PageTitle>Тіркелімдер</PageTitle>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-ink-soft">Әзірге тіркелім жоқ.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl ring-1 ring-line">
          <table className="w-full min-w-[48rem] bg-card text-left text-sm">
            <thead className="bg-paper-2">
              <tr>
                {["Іс-шара", "Аты-жөні", "Телефон", "Жасы", "Аумақ", "Күйі"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={String(r.id)}>
                  <td className="px-4 py-3">{r.events?.title_kz}</td>
                  <td className="px-4 py-3 font-medium">{r.full_name}</td>
                  <td className="px-4 py-3">{r.phone}</td>
                  <td className="px-4 py-3">{r.age ?? ""}</td>
                  <td className="px-4 py-3">{r.district_id ?? ""}</td>
                  <td className="px-4 py-3">
                    <StatusSelect value={String(r.status)} options={statuses} action={setRegistrationStatus.bind(null, String(r.id))} />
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
