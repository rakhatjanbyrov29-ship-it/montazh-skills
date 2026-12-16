// Эмблемы клубов КПЛ, вшитые в сайт (оригиналы клубов, только сжаты в WebP с прозрачностью).
// Логотип, загруженный в админ-панели (teams.logo_url), всегда главнее вшитого.
const files = import.meta.glob<string>("../assets/clubs/*.webp", { eager: true, query: "?url", import: "default" });

const BUILT_IN: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) BUILT_IN[path.replace(/^.*\/|\.webp$/g, "")] = url;

/** Логотип клуба: сначала из админ-панели, затем вшитый, иначе null (покажется монограмма). */
export function clubLogo(id: string | null | undefined, override?: string | null): string | null {
  return override || (id ? BUILT_IN[id] ?? null : null);
}
