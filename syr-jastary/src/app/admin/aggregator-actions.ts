"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/auth";
import { NEWS_CATEGORIES } from "@/lib/news-filters";

const PATH = "/admin/aggregator";

function refresh() {
  revalidatePath(PATH);
  revalidatePath("/[lang]/news", "page");
  revalidatePath("/[lang]", "page");
}

/** Дереккөзді қосу/өшіру, суретке рұқсат, «тек жастар сайты» белгісі — тек әкімші. */
export async function setSourceFlag(id: string, flag: string, value: boolean) {
  const staff = await requireStaff("admin");
  const key = z.enum(["enabled", "images_allowed", "youth_only"]).parse(flag);
  const { error } = await staff.supabase.from("news_sources").update({ [key]: value }).eq("id", z.string().max(40).parse(id));
  if (error) throw new Error(error.message);
  refresh();
}

const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((u) => u.startsWith("https://"), "Сілтеме https:// деп басталуы керек");

export type AggState = { ok?: boolean; error?: string; token?: string };

export async function saveSourceFeed(id: string, _prev: AggState, form: FormData): Promise<AggState> {
  const staff = await requireStaff("admin");
  const raw = String(form.get("feed_url") ?? "").trim();
  const parsed = raw ? httpsUrl.safeParse(raw) : { success: true as const, data: null };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Сілтеме дұрыс емес" };
  const kind = z.enum(["rss", "sitemap", "html"]).safeParse(form.get("kind"));
  if (!kind.success) return { error: "Түрін таңдаңыз" };
  const { error } = await staff.supabase
    .from("news_sources")
    .update({ feed_url: parsed.data, kind: kind.data })
    .eq("id", z.string().max(40).parse(id));
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}

const newSource = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, "Белгі: латын кіші әріптері, сан және сызықша (2–40 таңба)"),
  name: z.string().trim().min(2, "Атауын жазыңыз").max(120),
  site_url: httpsUrl,
  kind: z.enum(["rss", "sitemap", "html"]),
  feed_url: httpsUrl,
  lang: z.enum(["kz", "ru"]),
  region: z.enum(["kz", "qyzylorda"]),
  youth_only: z.boolean(),
});

export async function addSource(_prev: AggState, form: FormData): Promise<AggState> {
  const staff = await requireStaff("admin");
  const parsed = newSource.safeParse({
    id: form.get("id"),
    name: form.get("name"),
    site_url: form.get("site_url"),
    kind: form.get("kind"),
    feed_url: form.get("feed_url"),
    lang: form.get("lang"),
    region: form.get("region"),
    youth_only: form.get("youth_only") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Өрістерді тексеріңіз" };
  // Жаңа дереккөз өшірулі күйде қосылады: алдымен тексеріп, кейін қосасыз
  const { error } = await staff.supabase.from("news_sources").insert({ ...parsed.data, enabled: false, sort: 500 });
  if (error) return { error: error.code === "23505" ? "Мұндай белгісі бар дереккөз бар" : error.message };
  refresh();
  return { ok: true };
}

/** Жаңалықты жасыру/көрсету: редакторға да рұқсат. */
export async function setExternalStatus(id: string, status: string) {
  const staff = await requireStaff("editor");
  const s = z.enum(["published", "hidden", "filtered"]).parse(status);
  const { error } = await staff.supabase.from("news_external").update({ status: s }).eq("id", z.string().uuid().parse(id));
  if (error) throw new Error(error.message);
  refresh();
}

export async function setExternalCategory(id: string, category: string) {
  const staff = await requireStaff("editor");
  const c = z.enum(NEWS_CATEGORIES).parse(category);
  const { error } = await staff.supabase.from("news_external").update({ category: c }).eq("id", z.string().uuid().parse(id));
  if (error) throw new Error(error.message);
  refresh();
}

/**
 * Жинау кілтін жасау. Кілт бір рет көрсетіледі, базада тек sha256 хэші сақталады.
 * Ескі кілт бірден жарамсыз болады.
 */
export async function createIngestToken(): Promise<AggState> {
  const staff = await requireStaff("admin");
  const token = randomBytes(32).toString("base64url");
  const token_hash = createHash("sha256").update(token, "utf8").digest("hex");
  const { error } = await staff.supabase
    .from("news_ingest_keys")
    .upsert({ id: 1, token_hash, created_at: new Date().toISOString(), created_by: staff.userId });
  if (error) return { error: error.message };
  revalidatePath(PATH);
  return { ok: true, token };
}
