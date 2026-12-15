-- KAISAR ARENA 3D — этап 3: база данных Supabase.
-- Схема мест ДЕМОНСТРАЦИОННАЯ (20 секторов, 11 000 мест) до получения официальных данных.
-- Реальных платежей нет: оформление заказа — «тестовая оплата».
--
-- Безопасность:
--  * RLS включён на всех таблицах; права (GRANT) выданы явно и минимально.
--  * Изменения мест и заказов — только через функции (security definer, пустой search_path).
--  * Персональные данные (кто держит бронь, заказы, телефоны) видит только владелец и администратор.
--  * Роль пользователя меняет только администратор.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── роли и профили ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 32),
  role text not null default 'fan' check (role in ('fan', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Профиль пользователя. role: fan — зритель, admin — администратор.';

-- Профиль создаётся автоматически при регистрации (в том числе анонимной).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Проверка «текущий пользователь — администратор». Нужна в правилах RLS.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- ───────────────────────── стадион ─────────────────────────

create table public.sectors (
  id text primary key check (id ~ '^[A-D][1-9]$'),
  stand text not null check (stand in ('A', 'B', 'C', 'D')),
  idx int not null check (idx between 1 and 9),
  zone text not null check (zone in ('general', 'main', 'home-fans', 'away-fans')),
  rows_count int not null check (rows_count between 1 and 60),
  seats_per_row int not null check (seats_per_row between 1 and 80),
  press_rows int[] not null default '{}',
  unique (stand, idx)
);
comment on table public.sectors is 'Секторы (ДЕМО-схема). A/B — длинные трибуны, C — фан-зона «Кайсара», D — гостевая.';

create table public.seats (
  id text primary key,                        -- 'A3-R05-S12' — как в 3D-модели
  sector_id text not null references public.sectors (id) on delete cascade,
  row_no int not null,
  seat_no int not null,
  is_press boolean not null default false,
  unique (sector_id, row_no, seat_no)
);

-- Базовые цены по зонам (меняет администратор).
create table public.zone_prices (
  zone text primary key check (zone in ('general', 'main', 'home-fans', 'away-fans')),
  base_price int not null check (base_price between 0 and 10000000)
);

-- ───────────────────────── команды, игроки, матчи ─────────────────────────

create table public.teams (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name_kk text not null,
  name_ru text not null,
  name_en text not null,
  short text not null check (char_length(short) between 2 and 4),
  color text not null default '#d71920' check (color ~ '^#[0-9a-fA-F]{6}$'),
  ink text not null default '#ffffff' check (ink ~ '^#[0-9a-fA-F]{6}$'),
  is_home_club boolean not null default false
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id text not null references public.teams (id) on delete cascade,
  full_name text not null check (char_length(full_name) <= 120),
  shirt_number int check (shirt_number between 1 and 99),
  position text not null check (position in ('GK', 'DF', 'MF', 'FW')),
  photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index players_team_idx on public.players (team_id);

create table public.matches (
  id text primary key default ('m-' || replace(gen_random_uuid()::text, '-', '')) check (id ~ '^[a-z0-9-]{1,40}$'),
  home_team_id text not null references public.teams (id),
  away_team_id text not null references public.teams (id),
  kickoff timestamptz not null,
  competition text not null default 'league' check (competition in ('league', 'cup')),
  round text not null default '1',
  price_factor numeric(4, 2) not null default 1 check (price_factor between 0.1 and 10),
  big boolean not null default false,
  status text not null default 'on_sale' check (status in ('draft', 'on_sale', 'closed', 'cancelled')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (home_team_id <> away_team_id)
);
create index matches_kickoff_idx on public.matches (kickoff);

-- Отдельная цена сектора на матч (перекрывает расчёт по зоне).
create table public.price_overrides (
  match_id text not null references public.matches (id) on delete cascade,
  sector_id text not null references public.sectors (id) on delete cascade,
  price int not null check (price between 0 and 10000000),
  primary key (match_id, sector_id)
);

-- ───────────────────────── занятость мест ─────────────────────────

-- ПУБЛИЧНОЕ состояние мест: без персональных данных. Строки нет — место свободно.
-- Первичный ключ (match_id, seat_id) физически не даёт двум людям занять одно место.
create table public.seat_locks (
  match_id text not null references public.matches (id) on delete cascade,
  seat_id text not null references public.seats (id) on delete cascade,
  status text not null check (status in ('held', 'sold', 'blocked')),
  expires_at timestamptz,                     -- для held: когда бронь истекает
  updated_at timestamptz not null default now(),
  primary key (match_id, seat_id),
  check ((status = 'held') = (expires_at is not null))
);
create index seat_locks_expiry_idx on public.seat_locks (expires_at) where status = 'held';

-- ЗАКРЫТО: чья бронь. Видит только владелец.
create table public.seat_holds (
  match_id text not null,
  seat_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  price int not null,
  created_at timestamptz not null default now(),
  primary key (match_id, seat_id),
  foreign key (match_id, seat_id) references public.seat_locks (match_id, seat_id) on delete cascade
);
create index seat_holds_user_idx on public.seat_holds (user_id);

-- ───────────────────────── заказы и билеты ─────────────────────────

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  buyer_name text not null check (char_length(buyer_name) between 3 and 120),
  buyer_phone text not null check (buyer_phone ~ '^\+7 ?7\d{9}$'),
  buyer_email text not null check (buyer_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' and char_length(buyer_email) <= 200),
  total int not null check (total >= 0),
  status text not null default 'paid_test' check (status in ('paid_test', 'cancelled')),
  created_at timestamptz not null default now()
);
comment on column public.orders.status is 'paid_test — ТЕСТОВАЯ оплата без денег. Реальные платежи не подключены.';
create index orders_user_idx on public.orders (user_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  match_id text not null references public.matches (id),
  seat_id text not null references public.seats (id),
  price int not null check (price >= 0),
  qr_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  status text not null default 'valid' check (status in ('valid', 'used', 'cancelled')),
  created_at timestamptz not null default now()
);
-- Второй рубеж защиты от двойной продажи: на матч одно действующее место — один билет.
create unique index tickets_one_per_seat on public.tickets (match_id, seat_id) where status <> 'cancelled';
create index tickets_user_idx on public.tickets (user_id);
create index tickets_order_idx on public.tickets (order_id);

-- ───────────────────────── цена места (одна формула с сайтом) ─────────────────────────

create function public.seat_price(p_match text, p_seat text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(
    po.price,
    greatest(1000, (round(
      zp.base_price
      * (case when s.zone in ('general', 'main') and s.idx between 2 and 4 then 1.2 else 1 end)
      * (case when st.row_no <= 4 then 0.9 when st.row_no <= 14 then 1.1 else 1 end)
      * m.price_factor / 500.0) * 500)::int)
  )
  from public.seats st
  join public.sectors s on s.id = st.sector_id
  join public.matches m on m.id = p_match
  join public.zone_prices zp on zp.zone = s.zone
  left join public.price_overrides po on po.match_id = m.id and po.sector_id = s.id
  where st.id = p_seat;
$$;

-- ───────────────────────── бронирование (сервер) ─────────────────────────

-- Снять истёкшие брони. Вызывается по расписанию (pg_cron) и перед каждой бронью.
create function public.release_expired_holds() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.seat_locks where status = 'held' and expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

-- Забронировать места на 10 минут. Всё или ничего: если хоть одно место занято — ошибка seat_taken.
-- Все места одного покупателя на матч истекают одновременно (как таймер корзины на сайте).
create function public.hold_seats(p_match text, p_seats text[])
returns table (seat_id text, price int, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  v_exp timestamptz;
  v_have int;
  v_seat text;
  v_ok int;
begin
  if uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  if p_seats is null or cardinality(p_seats) = 0 or cardinality(p_seats) > 6 then
    raise exception 'bad_request' using errcode = '22023';
  end if;
  perform 1 from public.matches m where m.id = p_match and m.status = 'on_sale' and m.kickoff > now();
  if not found then raise exception 'sales_closed' using errcode = 'P0001'; end if;

  -- одна бронь на пользователя за раз: параллельные запросы того же человека идут по очереди
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));

  perform public.release_expired_holds();

  select count(*), min(l.expires_at) into v_have, v_exp
  from public.seat_holds h join public.seat_locks l using (match_id, seat_id)
  where h.user_id = uid and h.match_id = p_match;
  if v_have + cardinality(p_seats) > 6 then raise exception 'limit' using errcode = 'P0001'; end if;
  v_exp := coalesce(v_exp, now() + interval '10 minutes');

  foreach v_seat in array p_seats loop
    perform 1 from public.seats s where s.id = v_seat and not s.is_press;
    if not found then raise exception 'seat_taken' using errcode = 'P0001', detail = v_seat; end if;

    insert into public.seat_locks (match_id, seat_id, status, expires_at)
    values (p_match, v_seat, 'held', v_exp)
    on conflict on constraint seat_locks_pkey do nothing;
    get diagnostics v_ok = row_count;
    if v_ok = 0 then raise exception 'seat_taken' using errcode = 'P0001', detail = v_seat; end if;

    insert into public.seat_holds (match_id, seat_id, user_id, price)
    values (p_match, v_seat, uid, public.seat_price(p_match, v_seat));
  end loop;

  return query
    select h.seat_id, h.price, l.expires_at
    from public.seat_holds h join public.seat_locks l using (match_id, seat_id)
    where h.user_id = uid and h.match_id = p_match and h.seat_id = any (p_seats);
end $$;

-- Отменить свою бронь (места). Пустой список — снять все свои брони.
create function public.release_seats(p_match text default null, p_seats text[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  delete from public.seat_locks l
  using public.seat_holds h
  where h.match_id = l.match_id and h.seat_id = l.seat_id and l.status = 'held'
    and h.user_id = uid
    and (p_match is null or l.match_id = p_match)
    and (p_seats is null or l.seat_id = any (p_seats));
  get diagnostics n = row_count;
  return n;
end $$;

-- Мои действующие брони (для восстановления корзины после перезагрузки страницы).
create function public.my_holds()
returns table (match_id text, seat_id text, price int, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.match_id, h.seat_id, h.price, l.expires_at
  from public.seat_holds h join public.seat_locks l using (match_id, seat_id)
  where h.user_id = auth.uid() and l.status = 'held' and l.expires_at > now();
$$;

-- Тестовая оплата: все свои действующие брони → заказ и билеты. Денег не списывает.
create function public.checkout_test(p_name text, p_phone text, p_email text)
returns table (order_id uuid, order_code text, total int, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  v_order uuid;
  v_code text;
  v_total int;
  v_n int;
begin
  if uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));

  -- блокируем свои брони, чтобы их не сняли по расписанию посреди оплаты
  perform 1 from public.seat_locks l join public.seat_holds h using (match_id, seat_id)
  where h.user_id = uid and l.status = 'held' and l.expires_at > now()
  for update of l;

  select count(*), coalesce(sum(h.price), 0) into v_n, v_total
  from public.seat_holds h join public.seat_locks l using (match_id, seat_id)
  where h.user_id = uid and l.status = 'held' and l.expires_at > now();
  if v_n = 0 then raise exception 'hold_expired' using errcode = 'P0001'; end if;

  v_code := 'KA-' || upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
  insert into public.orders (code, user_id, buyer_name, buyer_phone, buyer_email, total)
  values (v_code, uid, trim(p_name), trim(p_phone), lower(trim(p_email)), v_total)
  returning id into v_order;

  insert into public.tickets (order_id, user_id, match_id, seat_id, price)
  select v_order, uid, h.match_id, h.seat_id, h.price
  from public.seat_holds h join public.seat_locks l using (match_id, seat_id)
  where h.user_id = uid and l.status = 'held' and l.expires_at > now();

  update public.seat_locks l set status = 'sold', expires_at = null, updated_at = now()
  from public.seat_holds h
  where h.match_id = l.match_id and h.seat_id = l.seat_id and h.user_id = uid
    and l.status = 'held' and l.expires_at > now();

  delete from public.seat_holds h where h.user_id = uid
    and exists (select 1 from public.seat_locks l where l.match_id = h.match_id and l.seat_id = h.seat_id and l.status = 'sold');

  return query select o.id, o.code, o.total, o.created_at from public.orders o where o.id = v_order;
end $$;

-- Свободные места по матчам (для списка матчей), без персональных данных.
create function public.match_availability()
returns table (match_id text, taken int)
language sql stable security definer set search_path = '' as $$
  select m.id, (select count(*)::int from public.seat_locks l
                where l.match_id = m.id and (l.status <> 'held' or l.expires_at > now()))
  from public.matches m;
$$;

-- ───────────────────────── администратор ─────────────────────────

create function public.set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('fan', 'admin') then raise exception 'bad_request' using errcode = '22023'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'cannot_demote_self' using errcode = 'P0001'; end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user;
end $$;

-- Администратор: вернуть проданное место в продажу (отмена билета).
create function public.admin_cancel_ticket(p_ticket uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.tickets set status = 'cancelled' where id = p_ticket and status = 'valid'
  returning match_id, seat_id into t;
  if t is null then return; end if;
  delete from public.seat_locks where match_id = t.match_id and seat_id = t.seat_id and status = 'sold';
end $$;

-- ───────────────────────── RLS ─────────────────────────

alter table public.profiles enable row level security;
alter table public.sectors enable row level security;
alter table public.seats enable row level security;
alter table public.zone_prices enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.price_overrides enable row level security;
alter table public.seat_locks enable row level security;
alter table public.seat_holds enable row level security;
alter table public.orders enable row level security;
alter table public.tickets enable row level security;

-- Профиль: читать/менять свой; администратор видит все.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Справочники: читают все; меняет только администратор.
create policy sectors_read on public.sectors for select to anon, authenticated using (true);
create policy seats_read on public.seats for select to anon, authenticated using (true);
create policy zone_prices_read on public.zone_prices for select to anon, authenticated using (true);
create policy teams_read on public.teams for select to anon, authenticated using (true);
create policy players_read on public.players for select to anon, authenticated using (active or (select public.is_admin()));
create policy matches_read on public.matches for select to anon, authenticated using (status <> 'draft' or (select public.is_admin()));
create policy price_overrides_read on public.price_overrides for select to anon, authenticated using (true);

create policy sectors_admin on public.sectors for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy seats_admin on public.seats for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy zone_prices_admin on public.zone_prices for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy teams_admin on public.teams for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy players_admin on public.players for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy matches_admin on public.matches for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy price_overrides_admin on public.price_overrides for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Занятость мест — видят все (без персональных данных); менять напрямую нельзя никому, только функциями.
create policy seat_locks_read on public.seat_locks for select to anon, authenticated using (true);
-- Чья бронь — только своя (и администратор).
create policy seat_holds_own on public.seat_holds for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
-- Заказы и билеты — только свои (и администратор).
create policy orders_own on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy tickets_own on public.tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ───────────────────────── GRANT (минимальные права) ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on public.sectors, public.seats, public.zone_prices, public.teams, public.players,
  public.matches, public.price_overrides, public.seat_locks to anon, authenticated;
grant select on public.profiles, public.seat_holds, public.orders, public.tickets to authenticated;
-- профиль: пользователь может менять только имя и телефон (роль — нет)
grant update (full_name, phone) on public.profiles to authenticated;
-- справочники для админ-панели (RLS пропускает только администратора)
grant insert, update, delete on public.sectors, public.seats, public.zone_prices, public.teams,
  public.players, public.matches, public.price_overrides to authenticated;

grant execute on function public.seat_price(text, text) to anon, authenticated;
grant execute on function public.match_availability() to anon, authenticated;
grant execute on function public.hold_seats(text, text[]) to authenticated;
grant execute on function public.release_seats(text, text[]) to authenticated;
grant execute on function public.my_holds() to authenticated;
grant execute on function public.checkout_test(text, text, text) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.set_user_role(uuid, text) to authenticated;
grant execute on function public.admin_cancel_ticket(uuid) to authenticated;
-- release_expired_holds и handle_new_user вызываются только сервером (расписание и триггер)

-- Новые таблицы и функции по умолчанию не открываются клиентам — права выдаются явно.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ───────────────────────── синхронизация в реальном времени ─────────────────────────

-- При удалении в событии придут только ключи (match_id, seat_id) — этого достаточно, данных о людях там нет.
alter table public.seat_locks replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.seat_locks;
    alter publication supabase_realtime add table public.matches;
  end if;
end $$;

-- Снятие истёкших броней каждую минуту (pg_cron). Если расширение не включено — брони всё равно
-- снимаются при каждой новой брони, а сайт сам показывает истёкшие места свободными.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('kaisar-release-expired-holds', '* * * * *', 'select public.release_expired_holds()');
  end if;
exception when others then
  raise notice 'pg_cron не включён: %', sqlerrm;
end $$;
