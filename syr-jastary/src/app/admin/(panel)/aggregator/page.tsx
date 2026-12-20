import Link from "next/link";
import {
  addSource,
  createIngestToken,
  saveSourceFeed,
  setExternalCategory,
  setExternalStatus,
  setSourceFlag,
} from "../../aggregator-actions";
import { AddSourceForm, FeedForm, FlagSwitch, TokenForm } from "@/components/admin/aggregator-forms";
import { StatusSelect } from "@/components/admin/status-select";
import { Alert, PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/auth";
import { getDict } from "@/lib/i18n";
import { NEWS_CATEGORIES } from "@/lib/news-filters";
import { cn } from "@/lib/utils";

type SourceRow = {
  id: string;
  name: string;
  site_url: string;
  kind: string;
  feed_url: string | null;
  lang: string;
  region: string;
  youth_only: boolean;
  images_allowed: boolean;
  enabled: boolean;
  note: string | null;
  last_run_at: string | null;
  last_status: string | null;
  last_error: string | null;
  last_added: number | null;
};

type ItemRow = {
  id: string;
  url: string;
  title: string;
  published_at: string;
  status: string;
  category: string;
  lang: string;
  region: string;
  news_sources: { name: string } | null;
};

const statusOptions = [
  { value: "published", label: "Сайтта" },
  { value: "hidden", label: "Жасырын" },
  { value: "filtered", label: "Сүзгіден өтпеген" },
];
const tabs = [
  { key: "published", label: "Сайттағы" },
  { key: "hidden", label: "Жасырылған" },
  { key: "filtered", label: "Сүзгіден өтпеген" },
];
const cat = getDict("kz").news.category;
const categoryOptions = NEWS_CATEGORIES.map((c) => ({ value: c, label: cat[c] }));

function when(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("kk-KZ", { timeZone: "Asia/Qyzylorda", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

const statusText: Record<string, string> = { ok: "Жұмыс істейді", empty: "Жаңа жастар жаңалығы жоқ", error: "Қате" };

export default async function AggregatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaff("editor");
  const isAdmin = staff.role === "admin" || staff.role === "owner";
  const sp = await searchParams;
  const tab = tabs.some((t) => t.key === sp.show) ? String(sp.show) : "published";

  const [sources, items, key] = await Promise.all([
    staff.supabase.from("news_sources").select("*").order("sort"),
    staff.supabase
      .from("news_external")
      .select("id,url,title,published_at,status,category,lang,region,news_sources(name)")
      .eq("status", tab)
      .order("published_at", { ascending: false })
      .limit(60),
    isAdmin ? staff.supabase.from("news_ingest_keys").select("created_at").maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);

  if (sources.error) {
    return (
      <>
        <PageTitle>Жаңалық агрегаторы</PageTitle>
        <Alert tone="warn">
          Агрегатор кестелері әлі жасалмаған. Supabase → SQL Editor ішінде <code>20261220000000_news_aggregator.sql</code> миграциясын іске қосыңыз (нұсқаулық:{" "}
          <code>docs/NEWS-AGGREGATOR.md</code>).
        </Alert>
      </>
    );
  }

  const list = (sources.data ?? []) as SourceRow[];
  const news = (items.data ?? []) as unknown as ItemRow[];
  const tokenAt = (key.data as { created_at: string } | null)?.created_at ?? null;
  const lastRun = list.reduce<string | null>((m, s) => (s.last_run_at && (!m || s.last_run_at > m) ? s.last_run_at : m), null);

  return (
    <>
      <PageTitle>Жаңалық агрегаторы</PageTitle>
      <p className="-mt-4 mb-10 max-w-3xl text-ink-soft">
        Жастар жаңалықтары әр 15 минут сайын төмендегі сайттардан жиналып, «Жаңалықтар» бөлімі мен басты беттегі блокқа түседі. Сайтта тек тақырып, қысқа сипаттама,
        күні және түпнұсқаға сілтеме көрсетіледі. Соңғы жинау: <strong>{when(lastRun)}</strong>.
      </p>

      {isAdmin && (
        <section className="mb-14">
          <h2 className="mb-2 text-xl font-semibold">Жинау кілті</h2>
          <p className="mb-5 max-w-2xl text-sm text-ink-soft">
            {tokenAt ? (
              <>
                Кілт {when(tokenAt)} жасалған. Жаңа кілт жасасаңыз, ескісі бірден жарамсыз болады.
              </>
            ) : (
              <>Кілт әлі жоқ. Оны жасап, GitHub Secrets-ке сақтағаннан кейін жинау басталады.</>
            )}
          </p>
          <TokenForm action={createIngestToken} hasToken={Boolean(tokenAt)} />
        </section>
      )}

      <section className="mb-14">
        <h2 className="mb-4 text-xl font-semibold">Дереккөздер</h2>
        <p className="mb-4 max-w-3xl text-sm text-ink-soft">
          «Суретке рұқсат» — сайттың ережесі фотосуреттерді қолдануға рұқсат берсе ғана қосыңыз. Сонда жаңалықта түпнұсқа мұқаба (RSS немесе og:image)
          көрсетіледі. Рұқсат болмаса, сайт санатқа сай фирмалық мұқабаны көрсетеді. Қосқанда — суреттер тек жаңадан жиналған жаңалықтарда пайда болады; өшіргенде — бірден жасырылады.
        </p>
        {!isAdmin && <p className="mb-4 text-sm text-ink-soft">Дереккөздерді тек әкімші өзгерте алады.</p>}
        <ul className="grid gap-3">
          {list.map((s) => (
            <li key={s.id} className={cn("grid gap-3 rounded-xl bg-card px-4 py-4 ring-1 ring-line lg:grid-cols-[1.2fr_1.6fr_1fr]", !s.enabled && "opacity-75")}>
              <div>
                <a href={s.site_url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
                  {s.name}
                </a>
                <p className="text-sm text-ink-soft">
                  {s.region === "qyzylorda" ? "Қызылорда облысы" : "Бүкіл Қазақстан"}, {s.lang === "ru" ? "орысша" : "қазақша"}
                </p>
                {s.note && <p className="mt-1 text-sm text-ink-soft">{s.note}</p>}
              </div>
              <div className="grid content-start gap-3">
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <FlagSwitch label="Қосулы" value={s.enabled} disabled={!isAdmin} action={setSourceFlag.bind(null, s.id, "enabled")} />
                  <FlagSwitch label="Суретке рұқсат" value={s.images_allowed} disabled={!isAdmin} action={setSourceFlag.bind(null, s.id, "images_allowed")} />
                  <FlagSwitch label="Тек жастар сайты" value={s.youth_only} disabled={!isAdmin} action={setSourceFlag.bind(null, s.id, "youth_only")} />
                </div>
                {isAdmin ? (
                  <FeedForm action={saveSourceFeed.bind(null, s.id)} feedUrl={s.feed_url} kind={s.kind} />
                ) : (
                  <p className="break-all text-sm text-ink-soft">{s.feed_url ?? "—"}</p>
                )}
              </div>
              <div className="text-sm">
                <p>
                  <span
                    className={cn(
                      "mr-2 inline-block size-2 rounded-full align-middle",
                      s.last_status === "ok" ? "bg-green" : s.last_status === "error" ? "bg-destructive" : "bg-ink-soft/40",
                    )}
                  />
                  {s.last_status ? statusText[s.last_status] : "Әлі жиналмаған"}
                </p>
                <p className="text-ink-soft">
                  {when(s.last_run_at)}
                  {s.last_run_at ? `, жаңа: ${s.last_added ?? 0}` : ""}
                </p>
                {s.last_error && <p className="mt-1 break-words text-destructive">{s.last_error}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {isAdmin && (
        <section className="mb-14">
          <h2 className="mb-2 text-xl font-semibold">Жаңа дереккөз</h2>
          <p className="mb-5 max-w-2xl text-sm text-ink-soft">
            Алдымен сайттың RSS арнасын іздеңіз (көбінесе /feed немесе /rss). Суретке рұқсатты сайт иесі келіскен жағдайда ғана қосыңыз.
          </p>
          <AddSourceForm action={addSource} />
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-semibold">Жиналған жаңалықтар</h2>
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Жаңалық күйі">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`/admin/aggregator?show=${t.key}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn("rounded-full px-4 py-1.5 text-sm ring-1 ring-line", tab === t.key ? "bg-ink text-paper" : "hover:bg-paper-2")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {tab === "filtered" && (
          <p className="mb-4 max-w-2xl text-sm text-ink-soft">
            Бұлар жастар сүзгісінен өтпеген жаңалықтар. Жастарға қатысты болса, күйін «Сайтта» деп өзгертіңіз.
          </p>
        )}
        {news.length === 0 ? (
          <p className="rounded-xl bg-card px-4 py-6 text-ink-soft ring-1 ring-line">Бұл тізімде жаңалық жоқ.</p>
        ) : (
          <ul className="grid gap-2">
            {news.map((n) => (
              <li key={n.id} className="grid gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-line md:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium hover:underline">
                    {n.title}
                  </a>
                  <p className="text-sm text-ink-soft">
                    {n.news_sources?.name ?? "—"}, {when(n.published_at)}, {n.lang === "ru" ? "орысша" : "қазақша"}
                    {n.region === "qyzylorda" ? ", Қызылорда облысы" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusSelect label="Санаты" value={n.category} options={categoryOptions} action={setExternalCategory.bind(null, n.id)} />
                  <StatusSelect value={n.status} options={statusOptions} action={setExternalStatus.bind(null, n.id)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
