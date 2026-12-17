/**
 * Состав из Supabase (его ведёт спортивный редактор в админ-панели).
 * Если база не подключена, недоступна или ещё без шестого SQL-файла — страница показывает встроенный состав.
 */
import { publicClient, sportsConfigured } from "../sports/provider";
import { natName, posName, type Line, type Player } from "./players";

interface Row {
  id: string;
  shirt_number: number | null;
  position: "GK" | "DF" | "MF" | "FW";
  photo_url: string | null;
  first_kk: string | null;
  first_ru: string | null;
  first_en: string | null;
  last_kk: string | null;
  last_ru: string | null;
  last_en: string | null;
  nat: string | null;
  born: string | null;
  pos_code: string | null;
  other_pos: string[] | null;
}
const LINE: Record<Row["position"], Line> = { GK: "gk", DF: "df", MF: "mf", FW: "fw" };

export async function loadSquad(): Promise<Player[] | null> {
  if (!sportsConfigured) return null;
  try {
    const db = await publicClient();
    const { data, error } = await db
      .from("players")
      .select("id,shirt_number,position,photo_url,first_kk,first_ru,first_en,last_kk,last_ru,last_en,nat,born,pos_code,other_pos,teams!inner(is_home_club)")
      .eq("teams.is_home_club", true)
      .eq("active", true)
      .not("first_en", "is", null)
      .order("shirt_number", { nullsFirst: false });
    if (error || !data?.length) return null;
    return (data as unknown as Row[])
      .filter((r) => r.shirt_number !== null)
      .map((r) => ({
        no: r.shirt_number!,
        line: LINE[r.position],
        first: { kk: r.first_kk || r.first_ru || r.first_en!, ru: r.first_ru || r.first_kk || r.first_en!, en: r.first_en! },
        last: { kk: r.last_kk || r.last_ru || r.last_en || "", ru: r.last_ru || r.last_kk || r.last_en || "", en: r.last_en || r.last_ru || "" },
        nat: r.nat ? natName(r.nat) : { kk: "—", ru: "—", en: "—" },
        born: r.born ?? "",
        pos: posName(r.pos_code ?? { GK: "gk", DF: "cb", MF: "cm", FW: "cf" }[r.position]),
        other: (r.other_pos ?? []).map(posName),
        photo: r.photo_url,
        id: r.id,
      }));
  } catch {
    return null;
  }
}
