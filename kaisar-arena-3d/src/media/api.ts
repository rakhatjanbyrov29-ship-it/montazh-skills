// Сохранённые шаблоны и библиотека логотипов спонсоров (девятый SQL-файл).
import { sb } from "../admin/api";
import type { Design, FormatId, Kind, Style } from "./types";

const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

export type Saved = Pick<Design, "style" | "format" | "lang" | "pal" | "bg" | "sponsors" | "ov">;
export interface TemplateRow { id: string; name: string; kind: Kind; style: Style; format: FormatId; data: Saved; updated_at: string }
export interface AssetRow { id: string; kind: "sponsor" | "background"; name: string; data_url: string }

export async function loadTemplates(): Promise<TemplateRow[]> {
  return ok(await sb!.from("media_templates").select("id,name,kind,style,format,data,updated_at").order("updated_at", { ascending: false }).limit(200)) as TemplateRow[];
}
export async function saveTemplate(name: string, d: Design, id?: string): Promise<TemplateRow> {
  const data: Saved = { style: d.style, format: d.format, lang: d.lang, pal: d.pal, bg: d.bg, sponsors: d.sponsors, ov: d.ov };
  const row = { name, kind: d.kind, style: d.style, format: d.format, data };
  const q = id ? sb!.from("media_templates").update(row).eq("id", id) : sb!.from("media_templates").insert(row);
  return ok(await q.select("id,name,kind,style,format,data,updated_at").single()) as TemplateRow;
}
export async function deleteTemplate(id: string) {
  ok(await sb!.from("media_templates").delete().eq("id", id).select("id").single());
}
export async function loadAssets(): Promise<AssetRow[]> {
  return ok(await sb!.from("media_assets").select("id,kind,name,data_url").order("created_at", { ascending: false }).limit(100)) as AssetRow[];
}
export async function addAsset(kind: AssetRow["kind"], name: string, data_url: string): Promise<AssetRow> {
  return ok(await sb!.from("media_assets").insert({ kind, name, data_url }).select("id,kind,name,data_url").single()) as AssetRow;
}
export async function deleteAsset(id: string) {
  ok(await sb!.from("media_assets").delete().eq("id", id).select("id").single());
}

/** Сжимает картинку в браузере. Фон — до 2160 px (JPEG), логотип — до 800 px (PNG/WebP с прозрачностью). */
export function shrink(file: File, kind: "background" | "logo" | "photo"): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Нужен файл PNG, JPG или WebP."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = kind === "background" ? 2160 : kind === "photo" ? 1600 : 800;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let out = kind === "background" ? c.toDataURL("image/jpeg", 0.86) : c.toDataURL("image/webp", 0.9);
      if (!out.startsWith("data:image/webp") && kind !== "background") out = c.toDataURL("image/png");
      if (out.length > 1_400_000) out = c.toDataURL("image/jpeg", 0.72);
      if (out.length > 1_400_000) return reject(new Error("Картинка слишком большая даже после сжатия."));
      resolve(out);
    };
    img.onerror = () => (URL.revokeObjectURL(url), reject(new Error("Не удалось открыть картинку.")));
    img.src = url;
  });
}
