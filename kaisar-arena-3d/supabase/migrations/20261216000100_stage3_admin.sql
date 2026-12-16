-- KAISAR ARENA 3D — админ-панель, часть 2: логотипы и фото, постоянные цены секторов,
-- закрытие и открытие мест, статистика мест.
-- Выполняется ПОСЛЕ 20261215000100_stage3_schema.sql и 20261215000200_stage3_seed.sql.
-- Безопасно: ничего не удаляет из данных. Все изменения разрешены только администратору (is_admin).

-- ───────────────────────── логотипы команд и фото игроков ─────────────────────────
-- Картинку админ-панель уменьшает в браузере и хранит прямо в строке (data:image/…) — до ~300 КБ.
-- Можно указать и ссылку https://. Другие виды ссылок (javascript: и т. п.) база не примет.

alter table public.teams add column if not exists logo_url text;
alter table public.teams drop constraint if exists teams_logo_url_check;
alter table public.teams add constraint teams_logo_url_check check (
  logo_url is null or (
    char_length(logo_url) <= 400000
    and logo_url ~ '^(https://[^[:space:]"''<>]+|data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$'
  )
);

alter table public.players drop constraint if exists players_photo_url_check;
alter table public.players add constraint players_photo_url_check check (
  photo_url is null or (
    char_length(photo_url) <= 400000
    and photo_url ~ '^(https://[^[:space:]"''<>]+|data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$'
  )
);

-- ───────────────────────── постоянные цены секторов ─────────────────────────
-- Цена сектора заменяет базовую цену зоны для этого сектора на всех матчах.
-- Дальше расчёт как обычно: × коэффициент матча, ряды 1–4 −10 %, ряды 5–14 +10 %, округление до 500 ₸.
-- Отдельная цена сектора на конкретный матч (price_overrides) по-прежнему главнее всего.

create table if not exists public.sector_prices (
  sector_id text primary key references public.sectors (id) on delete cascade,
  base_price int not null check (base_price between 0 and 10000000),
  updated_at timestamptz not null default now()
);
comment on table public.sector_prices is 'Постоянная базовая цена сектора (вместо цены зоны). Меняет администратор.';

alter table public.sector_prices enable row level security;
drop policy if exists sector_prices_read on public.sector_prices;
drop policy if exists sector_prices_admin on public.sector_prices;
create policy sector_prices_read on public.sector_prices for select to anon, authenticated using (true);
create policy sector_prices_admin on public.sector_prices for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.sector_prices to anon, authenticated;
grant insert, update, delete on public.sector_prices to authenticated;

-- Цена места: та же формула, что на сайте (src/tickets/data.ts → seatPrice).
create or replace function public.seat_price(p_match text, p_seat text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(
    po.price,
    greatest(1000, (round(
      coalesce(sp.base_price, zp.base_price)
      * (case when sp.base_price is null and s.zone in ('general', 'main') and s.idx between 2 and 4 then 1.2 else 1 end)
      * (case when st.row_no <= 4 then 0.9 when st.row_no <= 14 then 1.1 else 1 end)
      * m.price_factor / 500.0) * 500)::int)
  )
  from public.seats st
  join public.sectors s on s.id = st.sector_id
  join public.matches m on m.id = p_match
  join public.zone_prices zp on zp.zone = s.zone
  left join public.sector_prices sp on sp.sector_id = s.id
  left join public.price_overrides po on po.match_id = m.id and po.sector_id = s.id
  where st.id = p_seat;
$$;

-- ───────────────────────── закрыть / открыть места ─────────────────────────
-- Закрытое место — строка seat_locks со статусом blocked: сайт сразу (в реальном времени)
-- показывает его занятым, купить его нельзя. Занятые зрителями (бронь, продажа) места не трогаются.
--   p_matches — матчи; null = все будущие неотменённые матчи;
--   p_sector  — сектор ('A1'…'D5'); null = весь стадион;
--   p_rows    — ряды; null = все;  p_seats — номера мест; null = все;
--   p_close   — true закрыть, false открыть.
-- Возвращает число изменённых мест (по всем матчам).

create or replace function public.admin_close_seats(
  p_matches text[], p_sector text, p_rows int[], p_seats int[], p_close boolean
) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_close is null then raise exception 'bad_request' using errcode = '22023'; end if;

  if p_close then
    perform public.release_expired_holds();
    insert into public.seat_locks (match_id, seat_id, status, expires_at)
    select m.id, s.id, 'blocked', null
    from public.matches m
    cross join public.seats s
    where (case when p_matches is null then m.kickoff > now() and m.status <> 'cancelled' else m.id = any (p_matches) end)
      and (p_sector is null or s.sector_id = p_sector)
      and (p_rows is null or s.row_no = any (p_rows))
      and (p_seats is null or s.seat_no = any (p_seats))
      and not s.is_press
    on conflict on constraint seat_locks_pkey do nothing;
  else
    delete from public.seat_locks l
    using public.seats s, public.matches m
    where l.status = 'blocked' and s.id = l.seat_id and m.id = l.match_id
      and (case when p_matches is null then m.kickoff > now() and m.status <> 'cancelled' else m.id = any (p_matches) end)
      and (p_sector is null or s.sector_id = p_sector)
      and (p_rows is null or s.row_no = any (p_rows))
      and (p_seats is null or s.seat_no = any (p_seats));
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────────────────── статистика мест ─────────────────────────
-- По секторам выбранного матча: всего, ложа прессы, свободно, забронировано, продано, закрыто.

create or replace function public.admin_seat_stats(p_match text)
returns table (sector_id text, total int, press int, free int, held int, sold int, blocked int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select s.sector_id,
    count(*)::int,
    count(*) filter (where s.is_press)::int,
    count(*) filter (where not s.is_press and (l.status is null or (l.status = 'held' and l.expires_at <= now())))::int,
    count(*) filter (where l.status = 'held' and l.expires_at > now())::int,
    count(*) filter (where l.status = 'sold')::int,
    count(*) filter (where l.status = 'blocked')::int
  from public.seats s
  left join public.seat_locks l on l.seat_id = s.id and l.match_id = p_match
  group by s.sector_id
  order by s.sector_id;
end $$;

revoke all on function public.admin_close_seats(text[], text, int[], int[], boolean) from public, anon;
revoke all on function public.admin_seat_stats(text) from public, anon;
grant execute on function public.admin_close_seats(text[], text, int[], int[], boolean) to authenticated;
grant execute on function public.admin_seat_stats(text) to authenticated;
