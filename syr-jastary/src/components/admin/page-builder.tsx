"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePage, uploadMedia } from "@/app/admin/actions";
import { blockLabels, blockTypes, newBlock, type Block, type BlockType, type L } from "@/lib/blocks";
import { Alert, btnGhost, btnPrimary, inputCls } from "./ui";

type PageRow = {
  id: string;
  slug: string;
  title_kz: string;
  title_ru: string | null;
  seo_title_kz: string | null;
  seo_title_ru: string | null;
  seo_description_kz: string | null;
  seo_description_ru: string | null;
  status: "draft" | "published";
  blocks: Block[];
};

const emptyL = (): L => ({ kz: "", ru: "" });

function LInput({ label, value, onChange, multiline }: { label: string; value: L; onChange: (v: L) => void; multiline?: boolean }) {
  const Tag = multiline ? "textarea" : "input";
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {(["kz", "ru"] as const).map((lng) => (
        <label key={lng} className="text-xs text-ink-soft">
          {lng === "kz" ? "Қазақша" : "Орысша"}
          <Tag
            value={value?.[lng] ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...(value ?? emptyL()), [lng]: e.target.value })}
            rows={multiline ? 5 : undefined}
            className={inputCls}
          />
        </label>
      ))}
    </fieldset>
  );
}

function UrlInput({ label, value, onChange, upload }: { label: string; value: string; onChange: (v: string) => void; upload?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <label className="text-sm font-medium">
        {label}
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://… немесе /…" className={inputCls} />
      </label>
      {upload && (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          aria-label={`${label}: файл жүктеу`}
          disabled={busy}
          className="mt-2 text-sm"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setErr(null);
            const fd = new FormData();
            fd.set("file", file);
            const r = await uploadMedia(fd);
            setBusy(false);
            if (r.url) onChange(r.url);
            else setErr(r.error ?? "Қате");
          }}
        />
      )}
      {err && <p className="mt-1 text-sm text-destructive">{err}</p>}
    </div>
  );
}

function ListEditor<T>({ items, onChange, make, render, addLabel }: { items: T[]; onChange: (v: T[]) => void; make: () => T; render: (it: T, set: (v: T) => void) => React.ReactNode; addLabel: string }) {
  return (
    <div className="grid gap-3">
      {items.map((it, i) => (
        <div key={i} className="grid gap-3 rounded-lg bg-paper-2 p-3">
          {render(it, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}
          <button type="button" className="justify-self-start text-sm text-destructive underline" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            Элементті өшіру
          </button>
        </div>
      ))}
      <button type="button" className={btnGhost + " justify-self-start"} onClick={() => onChange([...items, make()])}>
        {addLabel}
      </button>
    </div>
  );
}

function BlockFields({ b, set }: { b: Block; set: (b: Block) => void }) {
  switch (b.type) {
    case "heading":
      return (
        <>
          <LInput label="Мәтін" value={b.text} onChange={(text) => set({ ...b, text })} />
          <label className="text-sm font-medium">
            Деңгейі
            <select value={b.level} onChange={(e) => set({ ...b, level: Number(e.target.value) as 2 | 3 })} className={inputCls}>
              <option value={2}>Үлкен (H2)</option>
              <option value={3}>Кіші (H3)</option>
            </select>
          </label>
        </>
      );
    case "text":
      return <LInput label="Мәтін (абзацтарды бос жолмен бөліңіз)" value={b.text} onChange={(text) => set({ ...b, text })} multiline />;
    case "photo":
      return (
        <>
          <UrlInput label="Фото" value={b.url} onChange={(url) => set({ ...b, url })} upload />
          <LInput label="Суреттің сипаттамасы (көзі нашар көретіндерге)" value={b.alt} onChange={(alt) => set({ ...b, alt })} />
          <LInput label="Жазу" value={b.caption} onChange={(caption) => set({ ...b, caption })} />
        </>
      );
    case "video":
      return (
        <>
          <UrlInput label="YouTube немесе .mp4 сілтемесі" value={b.url} onChange={(url) => set({ ...b, url })} />
          <LInput label="Атауы" value={b.title} onChange={(title) => set({ ...b, title })} />
        </>
      );
    case "gallery":
    case "carousel":
      return (
        <ListEditor
          items={b.images}
          onChange={(images) => set({ ...b, images })}
          make={() => ({ url: "", alt: emptyL() })}
          addLabel="Сурет қосу"
          render={(im, s) => (
            <>
              <UrlInput label="Сурет" value={im.url} onChange={(url) => s({ ...im, url })} upload />
              <LInput label="Сипаттамасы" value={im.alt} onChange={(alt) => s({ ...im, alt })} />
            </>
          )}
        />
      );
    case "cards":
      return (
        <ListEditor
          items={b.items}
          onChange={(items) => set({ ...b, items })}
          make={() => ({ title: emptyL(), text: emptyL(), url: "" })}
          addLabel="Карточка қосу"
          render={(c, s) => (
            <>
              <LInput label="Тақырып" value={c.title} onChange={(title) => s({ ...c, title })} />
              <LInput label="Мәтін" value={c.text} onChange={(text) => s({ ...c, text })} multiline />
              <UrlInput label="Сілтеме (міндетті емес)" value={c.url} onChange={(url) => s({ ...c, url })} />
            </>
          )}
        />
      );
    case "buttons":
      return (
        <ListEditor
          items={b.items}
          onChange={(items) => set({ ...b, items })}
          make={() => ({ label: emptyL(), url: "" })}
          addLabel="Батырма қосу"
          render={(c, s) => (
            <>
              <LInput label="Жазуы" value={c.label} onChange={(label) => s({ ...c, label })} />
              <UrlInput label="Сілтеме" value={c.url} onChange={(url) => s({ ...c, url })} />
            </>
          )}
        />
      );
    case "banner":
      return (
        <>
          <LInput label="Тақырып" value={b.title} onChange={(title) => set({ ...b, title })} />
          <LInput label="Мәтін" value={b.text} onChange={(text) => set({ ...b, text })} multiline />
          <LInput label="Батырма жазуы" value={b.label} onChange={(label) => set({ ...b, label })} />
          <UrlInput label="Батырма сілтемесі" value={b.url} onChange={(url) => set({ ...b, url })} />
          <label className="text-sm font-medium">
            Түсі
            <select value={b.tone} onChange={(e) => set({ ...b, tone: e.target.value as typeof b.tone })} className={inputCls}>
              <option value="green">Жасыл</option>
              <option value="blue">Көк</option>
              <option value="orange">Қызғылт сары</option>
              <option value="yellow">Сары</option>
              <option value="ink">Қою</option>
            </select>
          </label>
        </>
      );
    case "stats":
      return (
        <ListEditor
          items={b.items}
          onChange={(items) => set({ ...b, items })}
          make={() => ({ value: "", label: emptyL() })}
          addLabel="Көрсеткіш қосу"
          render={(c, s) => (
            <>
              <label className="text-sm font-medium">
                Мәні (тек расталған сан)
                <input value={c.value} onChange={(e) => s({ ...c, value: e.target.value })} className={inputCls} />
              </label>
              <LInput label="Белгі" value={c.label} onChange={(label) => s({ ...c, label })} />
            </>
          )}
        />
      );
    case "faq":
      return (
        <ListEditor
          items={b.items}
          onChange={(items) => set({ ...b, items })}
          make={() => ({ q: emptyL(), a: emptyL() })}
          addLabel="Сұрақ қосу"
          render={(c, s) => (
            <>
              <LInput label="Сұрақ" value={c.q} onChange={(q) => s({ ...c, q })} />
              <LInput label="Жауап" value={c.a} onChange={(a) => s({ ...c, a })} multiline />
            </>
          )}
        />
      );
    case "contact":
      return <p className="text-sm text-ink-soft">Баптаулардағы байланыс деректері автоматты түрде көрсетіледі.</p>;
    case "form":
      return <LInput label="Форма тақырыбы" value={b.title} onChange={(title) => set({ ...b, title })} />;
  }
}

export function PageBuilder({ initial }: { initial: PageRow | null }) {
  const router = useRouter();
  const [meta, setMeta] = useState({
    slug: initial?.slug ?? "",
    title_kz: initial?.title_kz ?? "",
    title_ru: initial?.title_ru ?? "",
    seo_title_kz: initial?.seo_title_kz ?? "",
    seo_title_ru: initial?.seo_title_ru ?? "",
    seo_description_kz: initial?.seo_description_kz ?? "",
    seo_description_ru: initial?.seo_description_ru ?? "",
    status: initial?.status ?? "draft",
  });
  const [blocks, setBlocks] = useState<Block[]>(initial?.blocks ?? []);
  const [adding, setAdding] = useState<BlockType>("text");
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
  };

  const save = () =>
    start(async () => {
      const nul = (s: string) => (s.trim() ? s.trim() : null);
      const r = await savePage(initial?.id ?? null, {
        ...meta,
        title_ru: nul(meta.title_ru),
        seo_title_kz: nul(meta.seo_title_kz),
        seo_title_ru: nul(meta.seo_title_ru),
        seo_description_kz: nul(meta.seo_description_kz),
        seo_description_ru: nul(meta.seo_description_ru),
        blocks,
      });
      setMsg(r);
      if (r.ok && !initial && r.id) router.replace(`/admin/pages/${r.id}`);
    });

  const m = (k: keyof typeof meta, label: string) => (
    <label className="text-sm font-medium">
      {label}
      <input value={meta[k]} onChange={(e) => setMeta({ ...meta, [k]: e.target.value })} className={inputCls} />
    </label>
  );

  return (
    <div className="mt-4 grid max-w-4xl gap-8">
      <h1 className="text-3xl font-bold">{initial ? meta.title_kz || "Бет" : "Жаңа бет"}</h1>
      <section className="grid gap-4 rounded-xl bg-card p-5 ring-1 ring-line sm:grid-cols-2">
        {m("title_kz", "Атауы (қаз.) *")}
        {m("title_ru", "Атауы (орыс.)")}
        {m("slug", "Сілтеме атауы (латынша) *")}
        <label className="text-sm font-medium">
          Күйі
          <select value={meta.status} onChange={(e) => setMeta({ ...meta, status: e.target.value as "draft" | "published" })} className={inputCls}>
            <option value="draft">Жоба</option>
            <option value="published">Жарияланған</option>
          </select>
        </label>
        {m("seo_title_kz", "SEO атауы (қаз.)")}
        {m("seo_title_ru", "SEO атауы (орыс.)")}
        {m("seo_description_kz", "SEO сипаттама (қаз.)")}
        {m("seo_description_ru", "SEO сипаттама (орыс.)")}
      </section>

      <ol className="grid gap-4">
        {blocks.map((b, i) => (
          <li key={b.id} className="rounded-xl bg-card p-5 ring-1 ring-line">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-semibold">
                {i + 1}. {blockLabels[b.type]}
              </h2>
              <div className="flex gap-1">
                <button type="button" onClick={() => move(i, -1)} className="rounded p-2 hover:bg-paper-2" aria-label="Жоғары жылжыту">
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button type="button" onClick={() => move(i, 1)} className="rounded p-2 hover:bg-paper-2" aria-label="Төмен жылжыту">
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm("Блокты өшіресіз бе?") && setBlocks(blocks.filter((x) => x.id !== b.id))}
                  className="rounded p-2 text-destructive hover:bg-destructive/10"
                  aria-label="Блокты өшіру"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </div>
            <div className="grid gap-4">
              <BlockFields b={b} set={(nb) => setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)))} />
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-line p-4">
        <label className="text-sm font-medium">
          Блок түрі
          <select value={adding} onChange={(e) => setAdding(e.target.value as BlockType)} className={inputCls}>
            {blockTypes.map((t) => (
              <option key={t} value={t}>
                {blockLabels[t]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={btnGhost} onClick={() => setBlocks([...blocks, newBlock(adding)])}>
          Блок қосу
        </button>
      </div>

      <div className="sticky bottom-0 flex items-center gap-4 border-t border-line bg-paper py-4">
        <button type="button" onClick={save} disabled={pending} className={btnPrimary}>
          {pending ? "Сақталуда…" : "Сақтау"}
        </button>
        {meta.status === "published" && meta.slug && (
          <a href={`/kz/p/${meta.slug}`} target="_blank" rel="noopener" className="text-sm underline">
            Сайтта ашу
          </a>
        )}
        <div aria-live="polite" className="min-w-0 flex-1">
          {msg?.error && <Alert>{msg.error}</Alert>}
          {msg?.ok && <Alert tone="ok">Сақталды.</Alert>}
        </div>
      </div>
    </div>
  );
}
