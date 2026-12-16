-- KAISAR ARENA · этап 7 — KAISAR FAN CENTER: кабинет болельщика и голосование «Лучший игрок матча».
-- Выполнять после файлов этапов 3–6. Повторный запуск безопасен. Реальные платежи не подключаются.

-- ───────────────────────── секретная «соль» для обезличивания адресов ─────────────────────────
-- Хранится только в базе; ни сайт, ни админ-панель её не читают.
create table if not exists public.app_secrets (
  name text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets (name, value)
values ('vote_salt', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

-- ───────────────────────── кабинет болельщика: привязка билетов ─────────────────────────

-- 1) С того же устройства: анонимная сессия, на которую куплены билеты, выдаёт одноразовый ключ,
--    затем вошедший болельщик предъявляет его. В базе хранится только хеш ключа, срок — 24 часа.
create table if not exists public.claim_tokens (
  token_hash text primary key,
  anon_user uuid not null,
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table public.claim_tokens enable row level security;
revoke all on public.claim_tokens from anon, authenticated;

-- 2) С другого устройства: номер заказа + телефон покупателя. Не больше 5 неудачных попыток в час
--    на аккаунт и 10 — на номер заказа.
create table if not exists public.claim_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  order_code text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists claim_attempts_user_idx on public.claim_attempts (user_id, created_at desc);
create index if not exists claim_attempts_code_idx on public.claim_attempts (order_code, created_at desc);
alter table public.claim_attempts enable row level security;
revoke all on public.claim_attempts from anon, authenticated;

create or replace function public.is_anon_user(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = p_user), false);
$$;

-- Переносит заказы, билеты и брони анонимного покупателя на зарегистрированного болельщика.
create or replace function public.move_purchases(p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  update public.orders set user_id = p_to where user_id = p_from;
  update public.tickets set user_id = p_to where user_id = p_from;
  get diagnostics v_n = row_count;
  delete from public.seat_holds h where h.user_id = p_from
    and exists (select 1 from public.seat_holds x where x.user_id = p_to and x.match_id = h.match_id and x.seat_id = h.seat_id);
  update public.seat_holds set user_id = p_to where user_id = p_from;
  return v_n;
end $$;
revoke all on function public.move_purchases(uuid, uuid) from public, anon, authenticated;

create or replace function public.fan_claim_start() returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_token text;
begin
  if uid is null or not public.is_anon_user(uid) then return null; end if;
  if not exists (select 1 from public.orders where user_id = uid) and not exists (select 1 from public.seat_holds where user_id = uid) then
    return null;
  end if;
  delete from public.claim_tokens where anon_user = uid or expires_at < now();
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.claim_tokens (token_hash, anon_user) values (encode(extensions.digest(v_token, 'sha256'), 'hex'), uid);
  return v_token;
end $$;

create or replace function public.fan_claim_device(p_token text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_from uuid;
begin
  if uid is null or public.is_anon_user(uid) then raise exception 'auth_required' using errcode = '28000'; end if;
  delete from public.claim_tokens
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and expires_at > now()
  returning anon_user into v_from;
  if v_from is null or v_from = uid or not public.is_anon_user(v_from) then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_from::text, 42));
  return public.move_purchases(v_from, uid);
end $$;

-- Ответ: {"result": "ok" | "mine" | "not_found" | "owned" | "rate_limited", "tickets": N}.
-- Ошибку не выбрасываем: иначе откатилась бы и запись о неудачной попытке (лимит перестал бы работать).
drop function if exists public.fan_claim_order(text, text);
create or replace function public.fan_claim_order(p_code text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_code text := left(upper(trim(coalesce(p_code, ''))), 20);
  v_phone text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  o record;
  v_n int;
begin
  if uid is null or public.is_anon_user(uid) then raise exception 'auth_required' using errcode = '28000'; end if;
  if (select count(*) from public.claim_attempts where user_id = uid and not ok and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.claim_attempts where order_code = v_code and not ok and created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('result', 'rate_limited', 'tickets', 0);
  end if;
  select id, user_id into o from public.orders
  where code = v_code and char_length(v_phone) = 10 and right(regexp_replace(buyer_phone, '\D', '', 'g'), 10) = v_phone
  for update;
  if o.id is null then
    insert into public.claim_attempts (user_id, order_code, ok) values (uid, v_code, false);
    return jsonb_build_object('result', 'not_found', 'tickets', 0);
  end if;
  if o.user_id = uid then return jsonb_build_object('result', 'mine', 'tickets', 0); end if;
  if not public.is_anon_user(o.user_id) then
    insert into public.claim_attempts (user_id, order_code, ok) values (uid, v_code, false);
    return jsonb_build_object('result', 'owned', 'tickets', 0);
  end if;
  insert into public.claim_attempts (user_id, order_code, ok) values (uid, v_code, true);
  update public.orders set user_id = uid where id = o.id;
  update public.tickets set user_id = uid where order_id = o.id;
  get diagnostics v_n = row_count;
  return jsonb_build_object('result', 'ok', 'tickets', v_n);
end $$;

-- История посещений: только свои билеты, прошедшие контроль (успешное QR-сканирование).
create or replace function public.my_attendance()
returns table (ticket_id uuid, ticket_code text, match_id text, kickoff timestamptz, home_team_id text, away_team_id text,
               competition text, round text, seat_id text, entered_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.code, m.id, m.kickoff, m.home_team_id, m.away_team_id, m.competition, m.round, t.seat_id, min(s.created_at)
  from public.tickets t
  join public.ticket_scans s on s.ticket_id = t.id and s.result = 'ok'
  join public.matches m on m.id = t.match_id
  where t.user_id = auth.uid() and auth.uid() is not null
  group by t.id, m.id
  order by m.kickoff desc;
$$;

-- Матчи моих билетов (в том числе прошедшие — общий каталог показывает только будущие).
create or replace function public.my_ticket_matches()
returns table (id text, home_team_id text, away_team_id text, kickoff timestamptz, competition text, round text, status text)
language sql stable security definer set search_path = '' as $$
  select distinct m.id, m.home_team_id, m.away_team_id, m.kickoff, m.competition, m.round, m.status
  from public.matches m join public.tickets t on t.match_id = m.id
  where t.user_id = auth.uid() and auth.uid() is not null;
$$;

-- ───────────────────────── голосование «Лучший игрок матча» ─────────────────────────

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 10)
    check (slug ~ '^[a-z0-9-]{4,40}$'),
  fixture_id uuid references public.fixtures (id) on delete set null,
  title_kk text check (char_length(title_kk) <= 120),
  title_ru text check (char_length(title_ru) <= 120),
  title_en text check (char_length(title_en) <= 120),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  closes_at timestamptz,
  hide_results boolean not null default true,
  results_published boolean not null default false,
  ip_limit int not null default 30 check (ip_limit between 1 and 100000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.polls.ip_limit is 'Сколько голосов принимается с одного интернет-адреса (мобильные операторы дают один адрес многим людям).';

create table if not exists public.poll_options (
  poll_id uuid not null references public.polls (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  sort int not null default 0,
  primary key (poll_id, player_id)
);

create table if not exists public.poll_votes (
  id bigint generated always as identity primary key,
  poll_id uuid not null references public.polls (id) on delete cascade,
  player_id uuid not null,
  voter uuid not null,
  ip_hash text,
  void boolean not null default false,
  created_at timestamptz not null default now(),
  unique (poll_id, voter)
);
create index if not exists poll_votes_poll_idx on public.poll_votes (poll_id, player_id) where not void;
create index if not exists poll_votes_ip_idx on public.poll_votes (poll_id, ip_hash);

drop trigger if exists polls_touch on public.polls;
create trigger polls_touch before update on public.polls for each row execute function public.touch_updated_at();

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
drop policy if exists polls_editor on public.polls;
drop policy if exists poll_options_editor on public.poll_options;
create policy polls_editor on public.polls for all to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
create policy poll_options_editor on public.poll_options for all to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
-- poll_votes: прямого доступа нет ни у кого; голос — только через cast_vote, итоги — через poll_view / poll_stats.
revoke all on public.poll_votes from anon, authenticated;
grant select, insert, update, delete on public.polls, public.poll_options to authenticated;

create or replace function public.poll_is_open(p public.polls) returns boolean
language sql stable set search_path = '' as $$
  select p.status = 'open' and (p.closes_at is null or p.closes_at > now());
$$;

-- Страница голосования: игроки, мой голос и итоги (итоги — только если их разрешено показывать).
create or replace function public.poll_view(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.polls;
  v_open boolean;
  v_show boolean;
  v_mine uuid;
  v_fx jsonb;
begin
  select * into p from public.polls where slug = lower(trim(coalesce(p_slug, '')));
  if p.id is null or (p.status = 'draft' and not public.is_editor()) then return null; end if;
  v_open := public.poll_is_open(p);
  v_show := p.results_published or not p.hide_results;
  if auth.uid() is not null then
    select v.player_id into v_mine from public.poll_votes v where v.poll_id = p.id and v.voter = auth.uid();
  end if;
  select jsonb_build_object('kickoff', f.kickoff, 'status', f.status, 'home_score', f.home_score, 'away_score', f.away_score,
           'home', jsonb_build_object('id', h.id, 'name_kk', h.name_kk, 'name_ru', h.name_ru, 'name_en', h.name_en, 'short', h.short,
                                      'color', h.color, 'ink', h.ink, 'home', h.is_home_club, 'logo', h.logo_url),
           'away', jsonb_build_object('id', a.id, 'name_kk', a.name_kk, 'name_ru', a.name_ru, 'name_en', a.name_en, 'short', a.short,
                                      'color', a.color, 'ink', a.ink, 'home', a.is_home_club, 'logo', a.logo_url))
  into v_fx
  from public.fixtures f join public.teams h on h.id = f.home_team_id join public.teams a on a.id = f.away_team_id
  where f.id = p.fixture_id;
  return jsonb_build_object(
    'slug', p.slug, 'title_kk', p.title_kk, 'title_ru', p.title_ru, 'title_en', p.title_en,
    'status', case when v_open then 'open' when p.status = 'draft' then 'draft' else 'closed' end,
    'closes_at', p.closes_at, 'show_results', v_show, 'my_vote', v_mine, 'fixture', v_fx,
    'total', case when v_show then (select count(*) from public.poll_votes v where v.poll_id = p.id and not v.void) end,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pl.id, 'no', pl.shirt_number, 'position', pl.position, 'pos_code', pl.pos_code, 'photo', pl.photo_url,
        'full_name', pl.full_name, 'first_kk', pl.first_kk, 'first_ru', pl.first_ru, 'first_en', pl.first_en,
        'last_kk', pl.last_kk, 'last_ru', pl.last_ru, 'last_en', pl.last_en,
        'votes', case when v_show then (select count(*) from public.poll_votes v where v.poll_id = p.id and v.player_id = pl.id and not v.void) end
      ) order by o.sort, pl.shirt_number)
      from public.poll_options o join public.players pl on pl.id = o.player_id
      where o.poll_id = p.id), '[]')
  );
end $$;

-- Голос одним нажатием. Нужна сессия (анонимная создаётся сайтом автоматически — регистрация не требуется).
-- Защита: один голос на сессию; лимит голосов с одного интернет-адреса; голосование должно быть открыто;
-- новые анонимные сессии Supabase Auth сам ограничивает по адресу (настройка Rate Limits).
create or replace function public.cast_vote(p_slug text, p_player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.polls;
  v_hdr jsonb;
  v_ip text;
  v_hash text;
  v_n int;
begin
  if uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  select * into p from public.polls where slug = lower(trim(coalesce(p_slug, '')));
  if p.id is null or p.status = 'draft' then raise exception 'poll_not_found' using errcode = 'P0001'; end if;
  if not public.poll_is_open(p) then raise exception 'poll_closed' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.poll_options where poll_id = p.id and player_id = p_player) then
    raise exception 'bad_option' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.poll_votes where poll_id = p.id and voter = uid) then
    raise exception 'already_voted' using errcode = 'P0001';
  end if;

  begin v_hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then v_hdr := null; end;
  v_ip := coalesce(nullif(trim(v_hdr ->> 'cf-connecting-ip'), ''), nullif(trim(split_part(coalesce(v_hdr ->> 'x-forwarded-for', ''), ',', 1)), ''),
                   nullif(trim(v_hdr ->> 'x-real-ip'), ''));
  if v_ip is not null then
    v_hash := encode(extensions.digest(v_ip || '|' || p.id::text || '|' || (select value from public.app_secrets where name = 'vote_salt'), 'sha256'), 'hex');
    perform pg_advisory_xact_lock(hashtextextended(v_hash, 77));
    select count(*) into v_n from public.poll_votes where poll_id = p.id and ip_hash = v_hash and not void;
    if v_n >= p.ip_limit then raise exception 'ip_limit' using errcode = 'P0001'; end if;
  end if;

  insert into public.poll_votes (poll_id, player_id, voter, ip_hash) values (p.id, p_player, uid, v_hash)
  on conflict (poll_id, voter) do nothing;
  if not found then raise exception 'already_voted' using errcode = 'P0001'; end if;
  return public.poll_view(p.slug);
end $$;

-- Статистика для редактора: голоса по игрокам, уникальные адреса, «подозрительные» адреса, голоса по часам.
create or replace function public.poll_stats(p_poll uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.poll_votes where poll_id = p_poll and not void),
    'void', (select count(*) from public.poll_votes where poll_id = p_poll and void),
    'ips', (select count(distinct ip_hash) from public.poll_votes where poll_id = p_poll and not void),
    'by_player', coalesce((select jsonb_object_agg(x.player_id, x.n) from (
        select player_id, count(*) n from public.poll_votes where poll_id = p_poll and not void group by player_id) x), '{}'),
    'top_ips', coalesce((select jsonb_agg(jsonb_build_object('ip', x.ip_hash, 'n', x.n, 'void', x.v) order by x.n desc) from (
        select ip_hash, count(*) n, bool_and(void) v from public.poll_votes where poll_id = p_poll and ip_hash is not null
        group by ip_hash order by count(*) desc limit 5) x), '[]'),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_array(x.h, x.n) order by x.h) from (
        select date_trunc('hour', created_at) h, count(*) n from public.poll_votes where poll_id = p_poll and not void
        group by 1 order by 1 desc limit 48) x), '[]')
  );
end $$;

-- Аннулировать (или вернуть) все голоса с одного обезличенного адреса — против накрутки.
create or replace function public.poll_void_ip(p_poll uuid, p_ip text, p_void boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not public.is_editor() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.poll_votes set void = p_void where poll_id = p_poll and ip_hash = p_ip;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ───────────────────────── права ─────────────────────────

revoke all on function public.fan_claim_start(), public.fan_claim_device(text), public.fan_claim_order(text, text),
  public.my_attendance(), public.my_ticket_matches(), public.poll_view(text), public.cast_vote(text, uuid),
  public.poll_stats(uuid), public.poll_void_ip(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.fan_claim_start() to authenticated;
grant execute on function public.fan_claim_device(text) to authenticated;
grant execute on function public.fan_claim_order(text, text) to authenticated;
grant execute on function public.my_attendance() to authenticated;
grant execute on function public.my_ticket_matches() to authenticated;
grant execute on function public.poll_view(text) to anon, authenticated;
grant execute on function public.cast_vote(text, uuid) to authenticated;
grant execute on function public.poll_stats(uuid) to authenticated;
grant execute on function public.poll_void_ip(uuid, text, boolean) to authenticated;
revoke all on function public.is_anon_user(uuid) from public, anon, authenticated;
revoke all on function public.poll_is_open(public.polls) from public, anon, authenticated;
