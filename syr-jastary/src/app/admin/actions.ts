"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff, type Staff } from "@/lib/admin/auth";
import { resources, type Field } from "@/lib/admin/resources";
import { blockTypes } from "@/lib/blocks";
import { opportunityCategories } from "@/lib/i18n";
import * as bg from "@/lib/admin/background";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { ok?: boolean; error?: string };

const TZ_OFFSET = "+05:00"; // Қазақстан, 2024 жылдан бері бірыңғай UTC+5

const MAX_UPLOAD = 10 * 1024 * 1024;
const allowedMime = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "video/mp4"]);

async function upload(staff: Staff, folder: string, file: File): Promise<string> {
  if (file.size > MAX_UPLOAD) throw new Error("Файл 10 МБ-тан үлкен.");
  if (!allowedMime.has(file.type)) throw new Error("Бұл файл түріне рұқсат жоқ (jpg, png, webp, avif, mp4).");
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await staff.supabase.storage.from("public-media").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Жүктеу сәтсіз: ${error.message}`);
  return staff.supabase.storage.from("public-media").getPublicUrl(path).data.publicUrl;
}

async function readField(staff: Staff, folder: string, f: Field, form: FormData): Promise<unknown> {
  const raw = form.get(f.name);
  const s = typeof raw === "string" ? raw.trim() : "";
  switch (f.type) {
    case "bool":
      return form.get(f.name) === "on";
    case "number":
      if (s === "") return null;
      if (!Number.isFinite(Number(s))) throw new Error(`«${f.label}» — сан болуы керек.`);
      return Number(s);
    case "datetime":
      return s ? new Date(`${s}:00${TZ_OFFSET}`).toISOString() : null;
    case "date":
      return s || null;
    case "slug":
      if (!/^[a-z0-9-]+$/.test(s)) throw new Error(`«${f.label}» — тек кіші латын әріптері, сандар және сызықша.`);
      return s;
    case "url":
      if (s && !/^https?:\/\//i.test(s)) throw new Error(`«${f.label}» — https:// деп басталуы керек.`);
      return s || null;
    case "image": {
      const file = form.get(`${f.name}__file`);
      if (file instanceof File && file.size > 0) return upload(staff, folder, file);
      if (s && !/^(https?:\/\/|\/)/.test(s)) throw new Error(`«${f.label}» — сілтеме дұрыс емес.`);
      return s || null;
    }
    default:
      return s || null;
  }
}

export async function saveResource(key: string, id: string | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const res = resources[key];
  if (!res) return { error: "Бөлім табылмады." };
  const staff = await requireStaff();
  const idCol = res.idColumn ?? "id";

  const payload: Record<string, unknown> = { ...(res.fixed ?? {}) };
  try {
    for (const f of res.fields) {
      const v = await readField(staff, res.table, f, form);
      if (f.required && (v === null || v === "")) return { error: `«${f.label}» толтырылуы керек.` };
      payload[f.name] = v;
    }
  } catch (e) {
    return { error: (e as Error).message };
  }

  const q = id ? staff.supabase.from(res.table).update(payload).eq(idCol, id) : staff.supabase.from(res.table).insert(payload);
  const { error } = await q;
  if (error) return { error: humanize(error.message) };

  revalidatePath("/", "layout");
  if (!id) redirect(`/admin/${key}`);
  return { ok: true };
}

export async function deleteResource(key: string, id: string) {
  const res = resources[key];
  if (!res) return;
  const staff = await requireStaff("admin");
  await staff.supabase.from(res.table).delete().eq(res.idColumn ?? "id", id);
  revalidatePath("/", "layout");
  redirect(`/admin/${key}`);
}

function humanize(msg: string) {
  if (msg.includes("duplicate key")) return "Мұндай сілтеме атауы бар. Басқасын таңдаңыз.";
  if (msg.includes("row-level security")) return "Рұқсат жоқ. Рөліңізді және 2FA-ны тексеріңіз.";
  if (msg.includes("stats_published_needs_value")) return "Мәні жоқ статистиканы жариялауға болмайды.";
  return msg;
}

/* ---------- Өтініштер мен тіркелімдер ---------- */
const appStatus = z.enum(["new", "in_progress", "done", "spam"]);
const regStatus = z.enum(["new", "confirmed", "cancelled"]);

export async function setApplicationStatus(id: string, status: string) {
  const staff = await requireStaff();
  const s = appStatus.parse(status);
  await staff.supabase.from("applications").update({ status: s }).eq("id", id);
  revalidatePath("/admin/applications");
}

export async function setRegistrationStatus(id: string, status: string) {
  const staff = await requireStaff();
  const s = regStatus.parse(status);
  await staff.supabase.from("event_registrations").update({ status: s }).eq("id", id);
  revalidatePath("/admin/registrations");
}

/* ---------- Баптаулар ---------- */
const settingSchemas = {
  contacts: z.object({
    instagram: z.string().trim().max(60).nullable(),
    address_kz: z.string().trim().max(300).nullable(),
    address_ru: z.string().trim().max(300).nullable(),
    phone: z.string().trim().max(40).nullable(),
    email: z.string().trim().max(160).nullable(),
    hours_kz: z.string().trim().max(200).nullable(),
    hours_ru: z.string().trim().max(200).nullable(),
  }),
  seo: z.object({
    title_kz: z.string().trim().max(120).nullable(),
    title_ru: z.string().trim().max(120).nullable(),
    description_kz: z.string().trim().max(300).nullable(),
    description_ru: z.string().trim().max(300).nullable(),
  }),
  about: z.object({ kz: z.string().trim().max(3000).nullable(), ru: z.string().trim().max(3000).nullable() }),
  ai: z.object({ enabled: z.boolean() }),
  design: z.object({ hero_image: z.string().trim().max(500).nullable() }),
  // «Мүмкіндіктер» карточкалары: әр санатқа сурет, атау және сипаттама (бос болса, әдепкісі)
  opportunity_cards: z.object(
    Object.fromEntries(
      opportunityCategories.flatMap((c) => [
        [`${c}_image`, z.string().trim().max(500).regex(/^(\/|https:\/\/)/).nullable()],
        [`${c}_title_kz`, z.string().trim().max(80).nullable()],
        [`${c}_title_ru`, z.string().trim().max(80).nullable()],
        [`${c}_desc_kz`, z.string().trim().max(200).nullable()],
        [`${c}_desc_ru`, z.string().trim().max(200).nullable()],
      ]),
    ),
  ),
};
/** Сурет жүктеуге болатын баптау өрістері */
const settingImageFields: Partial<Record<string, string[]>> = {
  design: ["hero_image"],
  opportunity_cards: opportunityCategories.map((c) => `${c}_image`),
};
export type SettingKey = keyof typeof settingSchemas;

export async function saveSetting(key: SettingKey, _prev: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("admin");
  const schema = settingSchemas[key];
  if (!schema) return { error: "Белгісіз баптау." };
  const obj: Record<string, unknown> = {};
  for (const k of Object.keys(schema.shape)) {
    if (k === "enabled") obj[k] = form.get(k) === "on";
    else {
      const v = form.get(k);
      const val = typeof v === "string" ? v.trim() : "";
      obj[k] = val ? (k === "instagram" ? val.replace(/^@/, "") : val) : null;
    }
  }
  for (const field of settingImageFields[key] ?? []) {
    const file = form.get(`${field}__file`);
    if (file instanceof File && file.size > 0) {
      if (!file.type.startsWith("image/")) return { error: "Тек сурет жүктеуге болады (jpg, png, webp, avif)." };
      try {
        obj[field] = await upload(staff, "design", file);
      } catch (e) {
        return { error: (e as Error).message };
      }
    }
  }
  const parsed = schema.safeParse(obj);
  if (!parsed.success) return { error: "Өрістерді тексеріңіз." };
  const { error } = await staff.supabase.from("site_settings").upsert({ key, value: parsed.data, is_public: true });
  if (error) return { error: humanize(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------- Пайдаланушылар (тек owner) ---------- */
export async function setUserRole(userId: string, role: string) {
  const staff = await requireStaff("owner");
  const r = z.enum(["none", "editor", "admin", "owner"]).parse(role);
  await staff.supabase.from("profiles").update({ role: r }).eq("id", userId);
  revalidatePath("/admin/settings");
}

/* ---------- Бет конструкторы ---------- */
const blockSchema = z
  .object({ id: z.string().max(64), type: z.enum(blockTypes as [string, ...string[]]) })
  .passthrough()
  .superRefine((b, ctx) => {
    // Барлық L-өрістер мен сілтемелер шектелген ұзындықта болуы керек
    const json = JSON.stringify(b);
    if (json.length > 60000) ctx.addIssue({ code: "custom", message: "Блок тым үлкен" });
  });

const pageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title_kz: z.string().trim().min(1).max(200),
  title_ru: z.string().trim().max(200).nullable(),
  seo_title_kz: z.string().trim().max(120).nullable(),
  seo_title_ru: z.string().trim().max(120).nullable(),
  seo_description_kz: z.string().trim().max(300).nullable(),
  seo_description_ru: z.string().trim().max(300).nullable(),
  status: z.enum(["draft", "published"]),
  blocks: z.array(blockSchema).max(200),
});

export async function savePage(id: string | null, data: unknown): Promise<ActionState & { id?: string }> {
  const staff = await requireStaff();
  const parsed = pageSchema.safeParse(data);
  if (!parsed.success) return { error: "Тексеріңіз: атауы мен сілтеме атауы (латынша) міндетті." };
  if (id) {
    const { error } = await staff.supabase.from("pages").update(parsed.data).eq("id", id);
    if (error) return { error: humanize(error.message) };
    revalidatePath("/", "layout");
    return { ok: true, id };
  }
  const { data: row, error } = await staff.supabase.from("pages").insert(parsed.data).select("id").single();
  if (error) return { error: humanize(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, id: row.id as string };
}

export async function uploadMedia(form: FormData): Promise<{ url?: string; error?: string }> {
  const staff = await requireStaff();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Файл таңдалмады." };
  try {
    return { url: await upload(staff, "pages", file) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect("/admin/login");
}

/* ---------- Фондық суреттер (тек admin / owner, site_settings арқылы) ---------- */
async function updateBackground(
  mutate: (list: bg.BgPhoto[], staff: Staff) => Promise<bg.BgPhoto[]> | bg.BgPhoto[],
): Promise<ActionState> {
  const staff = await requireStaff("admin");
  const { data, error: readError } = await staff.supabase.from("site_settings").select("value").eq("key", "background_photos").maybeSingle();
  if (readError) return { error: humanize(readError.message) };
  let next: bg.BgPhoto[];
  try {
    next = await mutate(bg.normalize(data?.value), staff);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { error } = await staff.supabase.from("site_settings").upsert({ key: "background_photos", value: { photos: next }, is_public: true });
  if (error) return { error: humanize(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

function imageFiles(form: FormData, name: string): File[] {
  const files = form.getAll(name).filter((f): f is File => f instanceof File && f.size > 0);
  if (files.some((f) => !f.type.startsWith("image/"))) throw new Error("Тек сурет жүктеуге болады (jpg, png, webp, avif).");
  return files;
}

export async function addBackgroundPhotos(_prev: ActionState, form: FormData): Promise<ActionState> {
  return updateBackground(async (list, staff) => {
    const files = imageFiles(form, "files");
    const link = String(form.get("url") ?? "").trim();
    if (link && !/^(\/|https:\/\/)/.test(link)) throw new Error("Сілтеме / немесе https:// деп басталуы керек.");
    if (!files.length && !link) throw new Error("Сурет таңдаңыз немесе сілтеме жазыңыз.");
    if (list.length + files.length + (link ? 1 : 0) > bg.MAX_BG_PHOTOS) throw new Error(`Ең көбі ${bg.MAX_BG_PHOTOS} сурет.`);
    const urls: string[] = [];
    for (const f of files) urls.push(await upload(staff, "background", f));
    if (link) urls.push(link);
    return bg.add(list, urls, () => crypto.randomUUID());
  });
}

export async function replaceBackgroundPhoto(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return updateBackground(async (list, staff) => {
    const [file] = imageFiles(form, "file");
    if (!file) throw new Error("Жаңа сурет таңдаңыз.");
    if (!list.some((p) => p.id === id)) throw new Error("Сурет табылмады, бетті жаңартыңыз.");
    return bg.replace(list, id, await upload(staff, "background", file));
  });
}

export async function removeBackgroundPhoto(id: string): Promise<ActionState> {
  return updateBackground((list) => bg.remove(list, id));
}

export async function moveBackgroundPhoto(id: string, delta: -1 | 1): Promise<ActionState> {
  return updateBackground((list) => bg.move(list, id, delta));
}
