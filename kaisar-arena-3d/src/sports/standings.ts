/**
 * Турнирная таблица из ПОДТВЕРЖДЁННЫХ результатов (fixture.confirmed) и ручных поправок очков.
 * Порядок при равенстве очков берётся из правил турнира (rules.tiebreak) — сверьте с регламентом КПЛ.
 * Личные встречи (h2h_*) считаются только между командами с одинаковыми очками;
 * если показатель разделил группу, для каждой оставшейся подгруппы личные встречи пересчитываются заново.
 */
import { DEFAULT_RULES, type Adjustment, type Fixture, type Rules, type Tiebreak } from "./types";

export type FormMark = "W" | "D" | "L";
export interface Row {
  team: string;
  pos: number;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  adj: number;
  /** Последние 5 матчей, старый → новый. */
  form: { r: FormMark; fixture: string }[];
}

const counted = (f: Fixture, tournament: string) =>
  f.tournament_id === tournament && f.confirmed && f.status === "finished" && f.home_score !== null && f.away_score !== null;

export function computeStandings(opts: { tournament: string; teams: string[]; fixtures: Fixture[]; adjust: Adjustment[]; rules?: Partial<Rules> | null }): Row[] {
  const rules = { ...DEFAULT_RULES, ...(opts.rules ?? {}) };
  // только участники турнира: матчи и поправки исключённых клубов в таблицу не попадают
  const member = new Set(opts.teams);
  const inside = (id: string) => member.size === 0 || member.has(id);
  const games = opts.fixtures.filter((f) => counted(f, opts.tournament) && inside(f.home_team_id) && inside(f.away_team_id)).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  const rows = new Map<string, Row>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { team: id, pos: 0, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, adj: 0, form: [] }));
    return r;
  };
  for (const id of opts.teams) row(id);
  for (const g of games) {
    const h = row(g.home_team_id);
    const a = row(g.away_team_id);
    const hs = g.home_score!;
    const as = g.away_score!;
    h.p++, a.p++;
    h.gf += hs, h.ga += as, a.gf += as, a.ga += hs;
    if (hs > as) {
      h.w++, a.l++, (h.pts += rules.win), (a.pts += rules.loss);
      h.form.push({ r: "W", fixture: g.id }), a.form.push({ r: "L", fixture: g.id });
    } else if (hs < as) {
      a.w++, h.l++, (a.pts += rules.win), (h.pts += rules.loss);
      h.form.push({ r: "L", fixture: g.id }), a.form.push({ r: "W", fixture: g.id });
    } else {
      h.d++, a.d++, (h.pts += rules.draw), (a.pts += rules.draw);
      h.form.push({ r: "D", fixture: g.id }), a.form.push({ r: "D", fixture: g.id });
    }
  }
  for (const x of opts.adjust) if (x.t === opts.tournament && inside(x.team)) {
    const r = row(x.team);
    r.adj += x.points;
    r.pts += x.points;
  }
  const list = [...rows.values()];
  for (const r of list) {
    r.gd = r.gf - r.ga;
    r.form = r.form.slice(-5);
  }

  const awayGf = (id: string) => games.reduce((s, g) => s + (g.away_team_id === id ? g.away_score! : 0), 0);
  // показатель команды в мини-таблице группы (личные встречи)
  const h2h = (group: Set<string>) => {
    const m = new Map<string, { pts: number; gd: number; gf: number }>();
    for (const id of group) m.set(id, { pts: 0, gd: 0, gf: 0 });
    for (const g of games) {
      if (!group.has(g.home_team_id) || !group.has(g.away_team_id)) continue;
      const h = m.get(g.home_team_id)!;
      const a = m.get(g.away_team_id)!;
      const hs = g.home_score!;
      const as = g.away_score!;
      h.gf += hs, a.gf += as, (h.gd += hs - as), (a.gd += as - hs);
      if (hs > as) h.pts += rules.win, (a.pts += rules.loss);
      else if (hs < as) a.pts += rules.win, (h.pts += rules.loss);
      else h.pts += rules.draw, (a.pts += rules.draw);
    }
    return m;
  };
  const value = (c: Tiebreak, r: Row, mini: Map<string, { pts: number; gd: number; gf: number }> | null): number => {
    switch (c) {
      case "h2h_points": return mini!.get(r.team)!.pts;
      case "h2h_gd": return mini!.get(r.team)!.gd;
      case "h2h_gf": return mini!.get(r.team)!.gf;
      case "gd": return r.gd;
      case "gf": return r.gf;
      case "wins": return r.w;
      case "away_gf": return awayGf(r.team);
    }
  };
  const sortGroup = (group: Row[], from: number): Row[] => {
    if (group.length < 2 || from >= rules.tiebreak.length) return group;
    const c = rules.tiebreak[from];
    const mini = c.startsWith("h2h") ? h2h(new Set(group.map((r) => r.team))) : null;
    const buckets = new Map<number, Row[]>();
    for (const r of group) {
      const v = value(c, r, mini);
      buckets.set(v, [...(buckets.get(v) ?? []), r]);
    }
    const ordered = [...buckets.entries()].sort((a, b) => b[0] - a[0]);
    if (ordered.length === 1) return sortGroup(group, from + 1);
    // группа разделилась: для подгрупп личные встречи считаются заново с первого показателя h2h
    const firstH2h = rules.tiebreak.findIndex((t) => t.startsWith("h2h"));
    return ordered.flatMap(([, sub]) => sortGroup(sub, c.startsWith("h2h") && firstH2h >= 0 ? firstH2h : from + 1));
  };

  const byPts = new Map<number, Row[]>();
  for (const r of list) byPts.set(r.pts, [...(byPts.get(r.pts) ?? []), r]);
  const sorted = [...byPts.entries()]
    .sort((a, b) => b[0] - a[0])
    .flatMap(([, g]) => sortGroup(g.sort((a, b) => a.team.localeCompare(b.team)), 0));
  sorted.forEach((r, i) => (r.pos = i + 1));
  return sorted;
}
