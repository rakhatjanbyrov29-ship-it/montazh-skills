-- KAISAR ARENA — этап 6: матч-центр, турнирная таблица, состав клуба, роль спортивного редактора.
-- Выполнять ПОСЛЕ пяти предыдущих файлов. Повторный запуск безопасен.
-- Результаты и статистика НЕ заполняются: их вводит редактор в админ-панели (позже — официальный API).

-- ───────────────────────── роль «спортивный редактор» ─────────────────────────

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('fan', 'admin', 'controller', 'editor'));
comment on table public.profiles is
  'Профиль пользователя. role: fan — зритель, admin — администратор, controller — контролёр на входе, editor — спортивный редактор (состав, матчи, таблица; без платежей и покупателей).';

-- Редактор или администратор: могут менять спортивные данные.
create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'));
$$;

create or replace function public.set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('fan', 'admin', 'controller', 'editor') then raise exception 'bad_request' using errcode = '22023'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'cannot_demote_self' using errcode = 'P0001'; end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user;
end $$;

-- ───────────────────────── футболисты: данные для страницы состава ─────────────────────────

alter table public.players
  add column if not exists first_kk text check (char_length(first_kk) <= 60),
  add column if not exists first_ru text check (char_length(first_ru) <= 60),
  add column if not exists first_en text check (char_length(first_en) <= 60),
  add column if not exists last_kk text check (char_length(last_kk) <= 60),
  add column if not exists last_ru text check (char_length(last_ru) <= 60),
  add column if not exists last_en text check (char_length(last_en) <= 60),
  add column if not exists nat text check (nat ~ '^[a-z]{2}$'),
  add column if not exists born date check (born between '1950-01-01' and '2020-12-31'),
  add column if not exists pos_code text check (pos_code in ('gk', 'cb', 'rb', 'lb', 'dm', 'cm', 'lm', 'rm', 'am', 'lam', 'ram', 'lw', 'rw', 'cf')),
  add column if not exists other_pos text[] not null default '{}' check (cardinality(other_pos) <= 4),
  add column if not exists updated_at timestamptz not null default now();

-- 13 футболистов «Кайсара» с карточек клуба. Фото не храним в базе: пустой photo_url = встроенный портрет по номеру.
-- Если игрок с таким номером уже заведён вручную — заполняются только пустые поля.
with src (no, line, f_kk, f_en, l_kk, l_en, nat, born, pos, other) as (values
  (1, 'GK', 'Нұрымжан', 'Nurymzhan', 'Салайдин', 'Salaidin', 'kz', date '1995-10-27', 'gk', '{}'::text[]),
  (15, 'DF', 'Нияз', 'Niyaz', 'Ыдырысов', 'Ydyrysov', 'kz', date '1999-07-21', 'cb', '{}'),
  (25, 'DF', 'Стефан', 'Stefan', 'Букорац', 'Bukorac', 'rs', date '1991-02-15', 'cb', '{}'),
  (17, 'DF', 'Саламат', 'Salamat', 'Жұмабеков', 'Zhumabekov', 'kz', date '2004-01-25', 'cb', '{}'),
  (5, 'DF', 'Әділет', 'Adilet', 'Кеңесбек', 'Kenesbek', 'kz', date '1996-01-05', 'rb', '{rm}'),
  (70, 'MF', 'Имо', 'Imo', 'Эзекиель', 'Ezekiel', 'ng', date '1993-10-24', 'lam', '{lm,ram}'),
  (7, 'MF', 'Батырхан', 'Batyrkhan', 'Тәжібай', 'Tazhibay', 'kz', date '2001-08-07', 'rm', '{lm}'),
  (12, 'MF', 'Сағи', 'Sagi', 'Совет', 'Sovet', 'kz', date '2000-03-15', 'lm', '{lb}'),
  (13, 'MF', 'Нұрәлі', 'Nurali', 'Жақсылық', 'Zhaksylyk', 'kz', date '2004-11-04', 'rm', '{ram}'),
  (6, 'MF', 'Ерсұлтан', 'Yersultan', 'Қалдыбеков', 'Kaldybekov', 'kz', date '2002-01-12', 'cm', '{dm,rm}'),
  (47, 'MF', 'Бақдаулет', 'Bakdaulet', 'Көңілімқос', 'Konilimkos', 'kz', date '2000-12-05', 'rm', '{ram}'),
  (29, 'FW', 'Рамазан', 'Ramazan', 'Бағдат', 'Bagdat', 'kz', date '2006-10-09', 'cf', '{am}'),
  (11, 'FW', 'Виктор', 'Victor', 'Мозес', 'Moses', 'ng', date '1990-12-12', 'cf', '{lam,am}')
), ins as (
  insert into public.players (team_id, full_name, shirt_number, position, active)
  select 'kaisar', s.f_kk || ' ' || s.l_kk, s.no, s.line, true from src s
  where exists (select 1 from public.teams where id = 'kaisar')
    and not exists (select 1 from public.players p where p.team_id = 'kaisar' and p.shirt_number = s.no)
  returning id
)
select count(*) from ins;

with src (no, f_kk, f_en, l_kk, l_en, nat, born, pos, other) as (values
  (1, 'Нұрымжан', 'Nurymzhan', 'Салайдин', 'Salaidin', 'kz', date '1995-10-27', 'gk', '{}'::text[]),
  (15, 'Нияз', 'Niyaz', 'Ыдырысов', 'Ydyrysov', 'kz', date '1999-07-21', 'cb', '{}'),
  (25, 'Стефан', 'Stefan', 'Букорац', 'Bukorac', 'rs', date '1991-02-15', 'cb', '{}'),
  (17, 'Саламат', 'Salamat', 'Жұмабеков', 'Zhumabekov', 'kz', date '2004-01-25', 'cb', '{}'),
  (5, 'Әділет', 'Adilet', 'Кеңесбек', 'Kenesbek', 'kz', date '1996-01-05', 'rb', '{rm}'),
  (70, 'Имо', 'Imo', 'Эзекиель', 'Ezekiel', 'ng', date '1993-10-24', 'lam', '{lm,ram}'),
  (7, 'Батырхан', 'Batyrkhan', 'Тәжібай', 'Tazhibay', 'kz', date '2001-08-07', 'rm', '{lm}'),
  (12, 'Сағи', 'Sagi', 'Совет', 'Sovet', 'kz', date '2000-03-15', 'lm', '{lb}'),
  (13, 'Нұрәлі', 'Nurali', 'Жақсылық', 'Zhaksylyk', 'kz', date '2004-11-04', 'rm', '{ram}'),
  (6, 'Ерсұлтан', 'Yersultan', 'Қалдыбеков', 'Kaldybekov', 'kz', date '2002-01-12', 'cm', '{dm,rm}'),
  (47, 'Бақдаулет', 'Bakdaulet', 'Көңілімқос', 'Konilimkos', 'kz', date '2000-12-05', 'rm', '{ram}'),
  (29, 'Рамазан', 'Ramazan', 'Бағдат', 'Bagdat', 'kz', date '2006-10-09', 'cf', '{am}'),
  (11, 'Виктор', 'Victor', 'Мозес', 'Moses', 'ng', date '1990-12-12', 'cf', '{lam,am}')
)
update public.players p set
  first_kk = coalesce(p.first_kk, s.f_kk), first_ru = coalesce(p.first_ru, s.f_kk), first_en = coalesce(p.first_en, s.f_en),
  last_kk = coalesce(p.last_kk, s.l_kk), last_ru = coalesce(p.last_ru, s.l_kk), last_en = coalesce(p.last_en, s.l_en),
  nat = coalesce(p.nat, s.nat), born = coalesce(p.born, s.born), pos_code = coalesce(p.pos_code, s.pos),
  other_pos = case when p.other_pos = '{}' then s.other else p.other_pos end
from src s where p.team_id = 'kaisar' and p.shirt_number = s.no and p.active;

-- ───────────────────────── турниры и команды ─────────────────────────

-- rules: очки и порядок дополнительных показателей при равенстве очков. Сверьте с регламентом КПЛ.
--   h2h_points / h2h_gd / h2h_gf — личные встречи (очки, разница, забитые); gd — общая разница; gf — забитые; wins — победы.
create table if not exists public.tournaments (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name_kk text not null check (char_length(name_kk) <= 80),
  name_ru text not null check (char_length(name_ru) <= 80),
  name_en text not null check (char_length(name_en) <= 80),
  season text not null check (char_length(season) <= 20),
  kind text not null default 'league' check (kind in ('league', 'cup', 'friendly')),
  rules jsonb not null default '{"win":3,"draw":1,"loss":0,"tiebreak":["h2h_points","h2h_gd","h2h_gf","gd","gf","wins"],"zones":[]}'::jsonb
    check (jsonb_typeof(rules) = 'object' and pg_column_size(rules) < 4000),
  is_main boolean not null default false,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
create unique index if not exists tournaments_one_main on public.tournaments ((true)) where is_main;

create table if not exists public.tournament_teams (
  tournament_id text not null references public.tournaments (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  primary key (tournament_id, team_id)
);

-- Ручные поправки к таблице (например, снятие очков решением КДК).
create table if not exists public.standing_adjustments (
  id uuid primary key default gen_random_uuid(),
  tournament_id text not null references public.tournaments (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  points int not null check (points between -99 and 99),
  reason text not null check (char_length(reason) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists standing_adj_t_idx on public.standing_adjustments (tournament_id);

-- ───────────────────────── матчи (спортивная часть) ─────────────────────────
-- Отдельно от матчей продажи билетов (matches): связь через ticket_match_id.
-- source/external_id — для будущего официального API (сейчас всегда 'manual').
create table if not exists public.fixtures (
  id uuid primary key default gen_random_uuid(),
  tournament_id text references public.tournaments (id) on delete set null,
  round text not null default '' check (char_length(round) <= 30),
  home_team_id text not null references public.teams (id),
  away_team_id text not null references public.teams (id),
  kickoff timestamptz not null,
  venue text not null default '' check (char_length(venue) <= 80),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ht', 'finished', 'postponed', 'cancelled')),
  period text check (period in ('1h', '2h', 'et1', 'et2', 'pen')),
  clock_start timestamptz,          -- когда начался текущий тайм: минуту считает браузер, без запросов к базе
  minute int check (minute between 0 and 150),  -- ручная минута, если часы не запущены
  home_score int check (home_score between 0 and 99),
  away_score int check (away_score between 0 and 99),
  home_pen int check (home_pen between 0 and 99),
  away_pen int check (away_pen between 0 and 99),
  auto_score boolean not null default true,     -- счёт считается из событий «гол»
  confirmed boolean not null default false,     -- в таблицу идут только подтверждённые результаты
  home_formation text check (home_formation ~ '^[1-6](-[1-6]){1,4}$'),
  away_formation text check (away_formation ~ '^[1-6](-[1-6]){1,4}$'),
  ticket_match_id text references public.matches (id) on delete set null,
  source text not null default 'manual' check (source ~ '^[a-z0-9_-]{2,20}$'),
  external_id text check (char_length(external_id) <= 80),
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  check (home_team_id <> away_team_id),
  check (not confirmed or status = 'finished')
);
create index if not exists fixtures_t_idx on public.fixtures (tournament_id, kickoff);
create index if not exists fixtures_kick_idx on public.fixtures (kickoff);
create unique index if not exists fixtures_ext_uq on public.fixtures (source, external_id) where external_id is not null;

-- side: команда игрока. own_goal засчитывается сопернику. player2: ассистент (гол) или ушедший игрок (замена).
create table if not exists public.fixture_events (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  kind text not null check (kind in ('goal', 'own_goal', 'pen_goal', 'pen_miss', 'yellow', 'second_yellow', 'red', 'sub', 'var')),
  side text not null check (side in ('home', 'away')),
  minute int not null check (minute between 0 and 130),
  extra int check (extra between 1 and 30),
  player text not null default '' check (char_length(player) <= 80),
  player2 text not null default '' check (char_length(player2) <= 80),
  note text not null default '' check (char_length(note) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists fixture_events_f_idx on public.fixture_events (fixture_id, minute);

create table if not exists public.fixture_stats (
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  possession int check (possession between 0 and 100),
  shots int check (shots between 0 and 99),
  shots_on int check (shots_on between 0 and 99),
  corners int check (corners between 0 and 99),
  offsides int check (offsides between 0 and 99),
  fouls int check (fouls between 0 and 99),
  primary key (fixture_id, side)
);

-- slot: порядок в схеме (0 — вратарь, дальше по линиям от защиты к атаке, слева направо). Запасные: starter = false.
create table if not exists public.fixture_lineups (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  starter boolean not null default true,
  slot int not null default 0 check (slot between 0 and 40),
  number int check (number between 1 and 99),
  name text not null check (char_length(name) between 1 and 80),
  player_id uuid references public.players (id) on delete set null
);
create index if not exists fixture_lineups_f_idx on public.fixture_lineups (fixture_id, side, starter, slot);

-- ───────────────────────── версия матча: дешёвая проверка «изменилось ли» ─────────────────────────

create or replace function public.fixture_bump() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists fixtures_bump on public.fixtures;
create trigger fixtures_bump before update on public.fixtures for each row execute function public.fixture_bump();

-- Изменение событий, статистики или составов поднимает версию матча; при auto_score пересчитывает счёт.
create or replace function public.fixture_child_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(new.fixture_id, old.fixture_id);
begin
  if tg_table_name = 'fixture_events' then
    update public.fixtures f set
      home_score = case when f.auto_score then s.h else f.home_score end,
      away_score = case when f.auto_score then s.a else f.away_score end
    from (
      select count(*) filter (where (e.kind in ('goal', 'pen_goal') and e.side = 'home') or (e.kind = 'own_goal' and e.side = 'away'))::int h,
             count(*) filter (where (e.kind in ('goal', 'pen_goal') and e.side = 'away') or (e.kind = 'own_goal' and e.side = 'home'))::int a
      from public.fixture_events e where e.fixture_id = v_id
    ) s where f.id = v_id;
  else
    update public.fixtures set updated_at = now() where id = v_id;
  end if;
  return null;
end $$;
drop trigger if exists fixture_events_changed on public.fixture_events;
drop trigger if exists fixture_stats_changed on public.fixture_stats;
drop trigger if exists fixture_lineups_changed on public.fixture_lineups;
create trigger fixture_events_changed after insert or update or delete on public.fixture_events for each row execute function public.fixture_child_changed();
create trigger fixture_stats_changed after insert or update or delete on public.fixture_stats for each row execute function public.fixture_child_changed();
create trigger fixture_lineups_changed after insert or update or delete on public.fixture_lineups for each row execute function public.fixture_child_changed();

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists players_touch on public.players;
create trigger players_touch before update on public.players for each row execute function public.touch_updated_at();
drop trigger if exists tournaments_touch on public.tournaments;
create trigger tournaments_touch before update on public.tournaments for each row execute function public.touch_updated_at();

-- ───────────────────────── быстрые запросы для сайта ─────────────────────────

-- Всё для матч-центра одним запросом: турниры, команды, матчи (без событий), поправки. Только публичные данные.
create or replace function public.sports_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'tournaments', coalesce((select jsonb_agg(to_jsonb(t) order by t.is_main desc, t.sort, t.id) from public.tournaments t), '[]'),
    'tteams', coalesce((select jsonb_agg(jsonb_build_array(x.tournament_id, x.team_id)) from public.tournament_teams x), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name_kk', t.name_kk, 'name_ru', t.name_ru, 'name_en', t.name_en,
        'short', t.short, 'color', t.color, 'ink', t.ink, 'home', t.is_home_club, 'logo', t.logo_url)) from public.teams t), '[]'),
    'fixtures', coalesce((select jsonb_agg(to_jsonb(f) - 'source' - 'external_id' order by f.kickoff)
        from (select * from public.fixtures order by kickoff desc limit 600) f), '[]'),
    'adjust', coalesce((select jsonb_agg(jsonb_build_object('t', a.tournament_id, 'team', a.team_id, 'points', a.points, 'reason', a.reason))
        from public.standing_adjustments a), '[]'),
    'rev', (select coalesce(max(extract(epoch from f.updated_at)), 0) from public.fixtures f)
  );
$$;

-- Подробности одного матча. Если версия не изменилась — возвращает null (почти ноль трафика при опросе).
create or replace function public.fixture_live(p_id uuid, p_version bigint default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when f.version = p_version then null else jsonb_build_object(
    'fixture', to_jsonb(f) - 'source' - 'external_id',
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'fixture_id' - 'created_at' order by e.minute, coalesce(e.extra, 0), e.created_at)
        from public.fixture_events e where e.fixture_id = f.id), '[]'),
    'stats', coalesce((select jsonb_agg(to_jsonb(s) - 'fixture_id') from public.fixture_stats s where s.fixture_id = f.id), '[]'),
    'lineups', coalesce((select jsonb_agg(to_jsonb(l) - 'fixture_id' - 'player_id' order by l.side, not l.starter, l.slot)
        from public.fixture_lineups l where l.fixture_id = f.id), '[]')
  ) end
  from public.fixtures f where f.id = p_id;
$$;

-- Когда менялись матчи последний раз (секунды). Сайт перезагружает данные, только если число выросло.
create or replace function public.sports_rev() returns double precision
language sql stable security invoker set search_path = '' as $$
  select coalesce(max(extract(epoch from updated_at)), 0)::double precision from public.fixtures;
$$;

-- ───────────────────────── RLS ─────────────────────────

alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.standing_adjustments enable row level security;
alter table public.fixtures enable row level security;
alter table public.fixture_events enable row level security;
alter table public.fixture_stats enable row level security;
alter table public.fixture_lineups enable row level security;

do $$
declare t text;
begin
  foreach t in array array['tournaments', 'tournament_teams', 'standing_adjustments', 'fixtures', 'fixture_events', 'fixture_stats', 'fixture_lineups'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_editor on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to anon, authenticated using (true)', t);
    execute format('create policy %1$s_editor on public.%1$s for all to authenticated using ((select public.is_editor())) with check ((select public.is_editor()))', t);
  end loop;
end $$;

-- Редактор ведёт состав (все футболисты) и команды (добавить/изменить, но не удалить — команды связаны с билетами).
drop policy if exists players_read on public.players;
create policy players_read on public.players for select to anon, authenticated using (active or (select public.is_editor()));
drop policy if exists players_editor on public.players;
create policy players_editor on public.players for all to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
drop policy if exists teams_editor_ins on public.teams;
drop policy if exists teams_editor_upd on public.teams;
create policy teams_editor_ins on public.teams for insert to authenticated with check ((select public.is_editor()));
create policy teams_editor_upd on public.teams for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
-- Заказы, билеты, платежи, профили, журнал проверок остаются только у администратора (и у владельца) — редактору их не видно.

-- ───────────────────────── GRANT ─────────────────────────

grant select on public.tournaments, public.tournament_teams, public.standing_adjustments, public.fixtures,
  public.fixture_events, public.fixture_stats, public.fixture_lineups to anon, authenticated;
grant insert, update, delete on public.tournaments, public.tournament_teams, public.standing_adjustments, public.fixtures,
  public.fixture_events, public.fixture_stats, public.fixture_lineups to authenticated;

revoke all on function public.is_editor() from public;
revoke all on function public.fixture_bump() from public, anon, authenticated;
revoke all on function public.fixture_child_changed() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.sports_snapshot() from public;
revoke all on function public.fixture_live(uuid, bigint) from public;
revoke all on function public.sports_rev() from public;
grant execute on function public.is_editor() to anon, authenticated;
grant execute on function public.sports_snapshot() to anon, authenticated;
grant execute on function public.fixture_live(uuid, bigint) to anon, authenticated;
grant execute on function public.sports_rev() to anon, authenticated;

-- ───────────────────────── начальные данные (без результатов) ─────────────────────────

-- Клубы КПЛ-2026, подтверждённые открытыми источниками. Остальных участников добавьте в админке
-- (вкладка «Команды», затем «Таблица»). Цвета новых клубов — нейтральные, поменяйте на клубные.
insert into public.teams (id, name_kk, name_ru, name_en, short, color, ink, is_home_club) values
  ('elimai', 'Елімай', 'Елимай', 'Elimai', 'ELM', '#3a3d44', '#ffffff', false),
  ('zhenis', 'Жеңіс', 'Женис', 'Zhenis', 'ZHN', '#3a3d44', '#ffffff', false),
  ('taraz', 'Тараз', 'Тараз', 'Taraz', 'TRZ', '#3a3d44', '#ffffff', false),
  ('atyrau', 'Атырау', 'Атырау', 'Atyrau', 'ATR', '#3a3d44', '#ffffff', false),
  ('kaspiy', 'Каспий', 'Каспий', 'Kaspiy', 'KSP', '#3a3d44', '#ffffff', false)
on conflict (id) do nothing;

insert into public.tournaments (id, name_kk, name_ru, name_en, season, kind, is_main) values
  ('kpl-2026', 'Қазақстан Премьер-лигасы', 'Премьер-лига Казахстана', 'Kazakhstan Premier League', '2026', 'league', true)
on conflict (id) do nothing;

insert into public.tournament_teams (tournament_id, team_id)
select 'kpl-2026', t.id from public.teams t
where t.id in ('kaisar', 'ordabasy', 'tobol', 'kairat', 'aktobe', 'astana', 'elimai', 'zhenis', 'taraz', 'atyrau', 'kaspiy')
on conflict do nothing;
