import { useCallback, useEffect, useState, type FormEvent } from "react";
import * as api from "./api";
import { clubLogo } from "../sports/clubs";
import kaisarLogo from "../assets/squad/crest.webp";
import type { Player, Position, TeamFull } from "./api";

type Say = (text: string, bad?: boolean) => void;

/** Логотип или монограмма команды. */
export function Crest({ t, size = 44 }: { t: Pick<TeamFull, "short" | "color" | "ink" | "logo_url"> & { id?: string; is_home_club?: boolean }; size?: number }) {
  const src = t.logo_url || (t.is_home_club ? kaisarLogo : clubLogo(t.id));
  return src ? (
    <img className="crest" src={src} alt="" width={size} height={size} loading="lazy" decoding="async" />
  ) : (
    <span className="crest mono" style={{ width: size, height: size, background: t.color, color: t.ink }}>{t.short}</span>
  );
}

/** Поле выбора картинки: уменьшает её и отдаёт data:image/… */
export function ImagePick({ label, value, max, onChange, say }: { label: string; value: string | null; max: number; onChange: (v: string | null) => void; say: Say }) {
  return (
    <div className="imgpick">
      <span className="lbl">{label}</span>
      <div className="row">
        {value && <img src={value} alt="" />}
        <label className="btn sm file">
          {value ? "Заменить" : "Загрузить"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) api.shrinkImage(f, max, "image/webp").then(onChange, (x) => say(api.errText(x), true));
            }}
          />
        </label>
        {value && <button type="button" className="btn ghost sm" onClick={() => onChange(null)}>Убрать</button>}
      </div>
    </div>
  );
}

const EMPTY: TeamFull = { id: "", name_kk: "", name_ru: "", name_en: "", short: "", color: "#d71920", ink: "#ffffff", is_home_club: false, logo_url: null };

export function Teams({ say, onChanged }: { say: Say; onChanged: () => void }) {
  const [list, setList] = useState<TeamFull[] | null>(null);
  const [edit, setEdit] = useState<{ t: TeamFull; isNew: boolean } | null>(null);
  const [players, setPlayers] = useState<string | null>(null);
  const load = useCallback(() => {
    api.loadTeams().then(setList).catch((e) => say(api.errText(e), true));
  }, [say]);
  useEffect(load, [load]);

  if (players) {
    const t = list?.find((x) => x.id === players);
    return t ? <Players team={t} say={say} back={() => setPlayers(null)} /> : null;
  }
  return (
    <>
      <div className="row between">
        <p className="muted">Команды показываются на сайте в списке матчей: название, сокращение и цвета.</p>
        <button className="btn red" onClick={() => setEdit({ t: { ...EMPTY }, isNew: true })}>Добавить команду</button>
      </div>
      {edit && (
        <TeamForm
          key={edit.t.id || "new"}
          init={edit.t}
          isNew={edit.isNew}
          say={say}
          done={(changed) => {
            setEdit(null);
            if (changed) {
              load();
              onChanged();
            }
          }}
        />
      )}
      {!list ? (
        <p className="muted center">Загрузка…</p>
      ) : (
        <ul className="teams">
          {list.map((t) => (
            <li key={t.id} className="card team">
              <Crest t={t} />
              <div>
                <b>{t.name_ru}</b>
                <small>
                  {t.name_kk} · {t.name_en} · {t.short}
                  {t.is_home_club ? " · домашний клуб" : ""}
                </small>
              </div>
              <div className="row">
                <button className="btn ghost sm" onClick={() => setPlayers(t.id)}>Игроки</button>
                <button className="btn sm" onClick={() => setEdit({ t, isNew: false })}>Изменить</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TeamForm({ init, isNew, say, done }: { init: TeamFull; isNew: boolean; say: Say; done: (changed: boolean) => void }) {
  const [t, setT] = useState(init);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const set = (p: Partial<TeamFull>) => setT((x) => ({ ...x, ...p }));
  const id = isNew ? api.teamSlug(t.name_en) : t.id;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (id.length < 2) return say("Впишите английское название — из него получится код команды.", true);
    setBusy(true);
    try {
      await api.saveTeam({ ...t, id, short: t.short.toUpperCase() }, isNew);
      say(isNew ? "Команда добавлена." : "Команда сохранена.");
      done(true);
    } catch (x) {
      say(api.errText(x), true);
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteTeam(t.id);
      say("Команда удалена.");
      done(true);
    } catch (x) {
      say(api.errText(x), true);
      setBusy(false);
      setDel(false);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <div className="row between">
        <h2>{isNew ? "Новая команда" : t.name_ru}</h2>
        <Crest t={t} size={56} />
      </div>
      <div className="grid3">
        <label>
          Название (қазақша)
          <input required maxLength={60} value={t.name_kk} onChange={(e) => set({ name_kk: e.target.value })} />
        </label>
        <label>
          Название (по-русски)
          <input required maxLength={60} value={t.name_ru} onChange={(e) => set({ name_ru: e.target.value })} />
        </label>
        <label>
          Название (English)
          <input required maxLength={60} value={t.name_en} onChange={(e) => set({ name_en: e.target.value })} />
        </label>
        <label>
          Сокращение (2–4 буквы)
          <input required minLength={2} maxLength={4} value={t.short} onChange={(e) => set({ short: e.target.value.toUpperCase() })} />
        </label>
        <label>
          Цвет команды
          <input type="color" value={t.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
        <label>
          Цвет текста на нём
          <input type="color" value={t.ink} onChange={(e) => set({ ink: e.target.value })} />
        </label>
      </div>
      {isNew && <p className="muted">Код команды: {id || "—"} (из английского названия, потом не меняется).</p>}
      <ImagePick label="Логотип (PNG, JPG или WebP; уменьшится до 256 px). Если не загружен — показывается встроенная эмблема клуба" value={t.logo_url} max={256} onChange={(v) => set({ logo_url: v })} say={say} />
      <div className="row">
        <button className="btn red" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button>
        <button type="button" className="btn ghost" onClick={() => done(false)}>Отмена</button>
        {!isNew &&
          !t.is_home_club &&
          (del ? (
            <>
              <span>Удалить команду и её игроков?</span>
              <button type="button" className="btn red sm" disabled={busy} onClick={remove}>Да, удалить</button>
              <button type="button" className="btn ghost sm" onClick={() => setDel(false)}>Нет</button>
            </>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setDel(true)}>Удалить</button>
          ))}
      </div>
    </form>
  );
}

// ───────────── игроки ─────────────

const NEW_PLAYER = (team_id: string): Player => ({ team_id, full_name: "", shirt_number: null, position: "MF", photo_url: null, active: true });

function Players({ team, say, back }: { team: TeamFull; say: Say; back: () => void }) {
  const [list, setList] = useState<Player[] | null>(null);
  const [edit, setEdit] = useState<Player | null>(null);
  const load = useCallback(() => {
    api.loadPlayers(team.id).then(setList).catch((e) => say(api.errText(e), true));
  }, [team.id, say]);
  useEffect(load, [load]);
  return (
    <>
      <div className="row between">
        <div className="row">
          <Crest t={team} />
          <h2>Игроки: {team.name_ru}</h2>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={back}>← Команды</button>
          <button className="btn red" onClick={() => setEdit(NEW_PLAYER(team.id))}>Добавить игрока</button>
        </div>
      </div>
      {edit && (
        <PlayerForm
          key={edit.id ?? "new"}
          init={edit}
          say={say}
          done={(changed) => {
            setEdit(null);
            if (changed) load();
          }}
        />
      )}
      {!list ? (
        <p className="muted center">Загрузка…</p>
      ) : list.length === 0 ? (
        <p className="muted center">Игроков пока нет.</p>
      ) : (
        <ul className="teams">
          {list.map((p) => (
            <li key={p.id} className={"card team" + (p.active ? "" : " off")}>
              {p.photo_url ? <img className="crest" src={p.photo_url} alt="" width={44} height={44} /> : <span className="crest mono">{p.shirt_number ?? "—"}</span>}
              <div>
                <b>
                  {p.shirt_number != null ? `${p.shirt_number}. ` : ""}
                  {p.full_name}
                </b>
                <small>
                  {api.POSITIONS[p.position]}
                  {p.active ? "" : " · скрыт"}
                </small>
              </div>
              <button className="btn sm" onClick={() => setEdit(p)}>Изменить</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function PlayerForm({ init, say, done }: { init: Player; say: Say; done: (changed: boolean) => void }) {
  const [p, setP] = useState(init);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const set = (x: Partial<Player>) => setP((o) => ({ ...o, ...x }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.savePlayer({ ...p, full_name: p.full_name.trim() });
      say(p.id ? "Игрок сохранён." : "Игрок добавлен.");
      done(true);
    } catch (x) {
      say(api.errText(x), true);
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.deletePlayer(p.id!);
      say("Игрок удалён.");
      done(true);
    } catch (x) {
      say(api.errText(x), true);
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>{p.id ? p.full_name : "Новый игрок"}</h2>
      <div className="grid3">
        <label>
          Имя и фамилия
          <input required maxLength={120} value={p.full_name} onChange={(e) => set({ full_name: e.target.value })} />
        </label>
        <label>
          Номер
          <input type="number" inputMode="numeric" min={1} max={99} value={p.shirt_number ?? ""} onChange={(e) => set({ shirt_number: e.target.value ? Math.round(Number(e.target.value)) : null })} />
        </label>
        <label>
          Позиция
          <select value={p.position} onChange={(e) => set({ position: e.target.value as Position })}>
            {(Object.keys(api.POSITIONS) as Position[]).map((k) => (
              <option key={k} value={k}>{api.POSITIONS[k]}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={p.active} onChange={(e) => set({ active: e.target.checked })} />
          Показывать на сайте
        </label>
      </div>
      <ImagePick label="Фото (уменьшится до 400 px)" value={p.photo_url} max={400} onChange={(v) => set({ photo_url: v })} say={say} />
      <div className="row">
        <button className="btn red" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button>
        <button type="button" className="btn ghost" onClick={() => done(false)}>Отмена</button>
        {p.id &&
          (del ? (
            <>
              <span>Удалить игрока?</span>
              <button type="button" className="btn red sm" disabled={busy} onClick={remove}>Да, удалить</button>
              <button type="button" className="btn ghost sm" onClick={() => setDel(false)}>Нет</button>
            </>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setDel(true)}>Удалить</button>
          ))}
      </div>
    </form>
  );
}
