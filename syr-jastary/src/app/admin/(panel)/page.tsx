import Link from "next/link";
import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { supabase } = await requireStaff();
  const { denied } = await searchParams;
  const count = async (table: string, f?: [string, string]) => {
    let q = supabase.from(table).select("*", { count: "exact", head: true });
    if (f) q = q.eq(f[0], f[1]);
    const { count } = await q;
    return count ?? 0;
  };
  const [newApps, newRegs, news, events, opps] = await Promise.all([
    count("applications", ["status", "new"]),
    count("event_registrations", ["status", "new"]),
    count("news", ["status", "published"]),
    count("events", ["status", "published"]),
    count("opportunities", ["status", "published"]),
  ]);
  const tiles = [
    { href: "/admin/applications", label: "Жаңа өтініштер", n: newApps },
    { href: "/admin/registrations", label: "Жаңа тіркелімдер", n: newRegs },
    { href: "/admin/news", label: "Жарияланған жаңалықтар", n: news },
    { href: "/admin/events", label: "Жарияланған іс-шаралар", n: events },
    { href: "/admin/opportunities", label: "Жарияланған мүмкіндіктер", n: opps },
  ];
  return (
    <>
      <PageTitle>Басты панель</PageTitle>
      {denied && <p className="mb-6 rounded-lg bg-facade/15 px-4 py-3 text-sm">Бұл бөлімге рөліңіз жетпейді.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {tiles.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="block rounded-xl bg-card p-5 ring-1 ring-line hover:ring-ink">
              <span className="text-sm text-ink-soft">{t.label}</span>
              <span className="mt-2 block font-display text-4xl font-bold">{t.n}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
