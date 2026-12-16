-- KAISAR ARENA 3D — этап 5: скорость при большом наплыве зрителей и защита от массовых броней.
-- Выполняется ПОСЛЕ четырёх предыдущих файлов. Данные не удаляет, повторный запуск безопасен.
-- Сайт работает и без этого файла (тогда он грузит данные по-старому, несколькими запросами).

-- ───────────────────────── каталог одним запросом ─────────────────────────
-- Раньше сайт при открытии делал 6 запросов (команды, матчи, цены, наценки, цены секторов, занятость).
-- Теперь — один. Работает с правами зрителя (security invoker): RLS действует как обычно.

create or replace function public.public_catalog() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'teams', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'name_kk', t.name_kk, 'name_ru', t.name_ru, 'name_en', t.name_en,
        'short', t.short, 'color', t.color, 'ink', t.ink)) from public.teams t), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'home_team_id', m.home_team_id, 'away_team_id', m.away_team_id, 'kickoff', m.kickoff,
        'competition', m.competition, 'round', m.round, 'price_factor', m.price_factor, 'big', m.big,
        'status', m.status) order by m.kickoff)
      from public.matches m where m.status in ('on_sale', 'closed') and m.kickoff > now()), '[]'::jsonb),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('zone', z.zone, 'base_price', z.base_price))
      from public.zone_prices z), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(jsonb_build_object('match_id', o.match_id, 'sector_id', o.sector_id, 'price', o.price))
      from public.price_overrides o), '[]'::jsonb),
    'sectors', coalesce((select jsonb_agg(jsonb_build_object('sector_id', p.sector_id, 'base_price', p.base_price))
      from public.sector_prices p), '[]'::jsonb),
    'avail', coalesce((select jsonb_agg(jsonb_build_object('match_id', a.match_id, 'taken', a.taken))
      from public.match_availability() a), '[]'::jsonb)
  );
$$;

-- ───────────────────────── карта мест одним запросом ─────────────────────────
-- Раньше занятые места матча читались страницами по 1000 строк (до 11 запросов на полный стадион).
-- Теперь — один компактный ответ: { "sold": [места], "blocked": [места], "held": { место: время окончания брони } }.
-- Только номера мест и статусы — никаких данных о людях.

create or replace function public.seat_map(p_match text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'sold', coalesce((select jsonb_agg(l.seat_id) from public.seat_locks l
      where l.match_id = p_match and l.status = 'sold'), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(l.seat_id) from public.seat_locks l
      where l.match_id = p_match and l.status = 'blocked'), '[]'::jsonb),
    'held', coalesce((select jsonb_object_agg(l.seat_id, l.expires_at) from public.seat_locks l
      where l.match_id = p_match and l.status = 'held' and l.expires_at > now()), '{}'::jsonb)
  );
$$;

-- ───────────────────────── защита от массовых автоматических броней ─────────────────────────
-- Уже было: не больше 6 мест на человека на матч, бронь живёт 10 минут.
-- Добавляем: не больше 30 успешных бронирований на человека за 10 минут.
-- Обычному зрителю хватает с запасом; программа, которая бронирует и отменяет места по кругу, упрётся в предел.

create table if not exists public.hold_rate (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null default now(),
  n int not null default 0
);
comment on table public.hold_rate is 'Счётчик бронирований на пользователя (защита от ботов). Клиентам недоступна.';
alter table public.hold_rate enable row level security;
revoke all on public.hold_rate from anon, authenticated;

create or replace function public.hold_seats(p_match text, p_seats text[])
returns table (seat_id text, price int, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  v_exp timestamptz;
  v_have int;
  v_seat text;
  v_ok int;
  v_n int;
begin
  if uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  if p_seats is null or cardinality(p_seats) = 0 or cardinality(p_seats) > 6 then
    raise exception 'bad_request' using errcode = '22023';
  end if;
  perform 1 from public.matches m where m.id = p_match and m.status = 'on_sale' and m.kickoff > now();
  if not found then raise exception 'sales_closed' using errcode = 'P0001'; end if;

  -- одна бронь на пользователя за раз: параллельные запросы того же человека идут по очереди
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));

  -- не больше 30 успешных бронирований за 10 минут (неудачная попытка счётчик не увеличивает)
  insert into public.hold_rate as r (user_id, window_start, n) values (uid, now(), 1)
  on conflict (user_id) do update set
    window_start = case when r.window_start < now() - interval '10 minutes' then now() else r.window_start end,
    n = case when r.window_start < now() - interval '10 minutes' then 1 else r.n + 1 end
  returning r.n into v_n;
  if v_n > 30 then raise exception 'rate_limited' using errcode = 'P0001'; end if;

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

-- ───────────────────────── права ─────────────────────────

revoke all on function public.public_catalog() from public;
revoke all on function public.seat_map(text) from public;
grant execute on function public.public_catalog() to anon, authenticated;
grant execute on function public.seat_map(text) to anon, authenticated;
grant execute on function public.hold_seats(text, text[]) to authenticated;

-- ───────────────────────── проверка ─────────────────────────
-- После выполнения запрос ниже должен вернуть: true, true, true
-- select to_regprocedure('public.public_catalog()') is not null,
--        to_regprocedure('public.seat_map(text)') is not null,
--        to_regclass('public.hold_rate') is not null;
