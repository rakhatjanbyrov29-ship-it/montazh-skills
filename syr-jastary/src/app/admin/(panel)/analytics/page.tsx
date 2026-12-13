import { PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";

function thirtyDaysAgo() {
  return new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
}

export default async function Analytics() {
  const { supabase } = await requireStaff();
  const since = thirtyDaysAgo();
  const c = async (table: string) => (await supabase.from(table).select("*", { count: "exact", head: true }).gte("created_at", since)).count ?? 0;
  const [apps, regs] = await Promise.all([c("applications"), c("event_registrations")]);
  return (
    <>
      <PageTitle>Аналитика</PageTitle>
      <dl className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-card p-5 ring-1 ring-line">
          <dt className="text-sm text-ink-soft">Соңғы 30 күндегі өтініштер</dt>
          <dd className="mt-2 font-display text-4xl font-bold">{apps}</dd>
        </div>
        <div className="rounded-xl bg-card p-5 ring-1 ring-line">
          <dt className="text-sm text-ink-soft">Соңғы 30 күндегі тіркелімдер</dt>
          <dd className="mt-2 font-display text-4xl font-bold">{regs}</dd>
        </div>
      </dl>
      <p className="mt-8 max-w-2xl rounded-xl border border-dashed border-line p-6 text-ink-soft">
        Сайтқа кірушілер санағы (Яндекс Метрика, Google Analytics немесе Vercel Analytics) әлі қосылмаған. Қосу жолы docs/DEPLOY.md файлында.
      </p>
    </>
  );
}
