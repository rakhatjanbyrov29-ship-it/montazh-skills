-- KAISAR ARENA 3D — этап 4: электронные билеты, контроль входа, посещаемость, задел под оплату.
-- Выполняется ПОСЛЕ трёх предыдущих файлов. Данные не удаляет, повторный запуск безопасен.
-- Оплата по-прежнему ТЕСТОВАЯ: деньги не списываются.

-- ───────────────────────── роль «контролёр» ─────────────────────────

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('fan', 'admin', 'controller'));
comment on table public.profiles is 'Профиль пользователя. role: fan — зритель, admin — администратор, controller — контролёр на входе.';

-- Сотрудник на входе: контролёр или администратор.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'controller'));
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role from public.profiles p where p.id = auth.uid()), 'anon');
$$;

create or replace function public.set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('fan', 'admin', 'controller') then raise exception 'bad_request' using errcode = '22023'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'cannot_demote_self' using errcode = 'P0001'; end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user;
end $$;

-- Назначить роль по почте (аккаунт сначала создают в Supabase: Authentication → Users → Add user).
create or replace function public.admin_set_role_by_email(p_email text, p_role text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email)) and not coalesce(u.is_anonymous, false);
  if v_id is null then return false; end if;
  perform public.set_user_role(v_id, p_role);
  return true;
end $$;

-- Сотрудники: почта и роль (зрители не показываются).
create or replace function public.admin_staff()
returns table (user_id uuid, email text, role text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select p.id, u.email::text, p.role from public.profiles p join auth.users u on u.id = p.id
    where p.role <> 'fan' order by p.role, u.email;
end $$;

-- ───────────────────────── заказы и билеты ─────────────────────────

-- Почта покупателя — по желанию (обязательны имя и телефон).
alter table public.orders alter column buyer_email drop not null;
alter table public.orders drop constraint if exists orders_buyer_email_check;
alter table public.orders add constraint orders_buyer_email_check check (
  buyer_email is null or (buyer_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' and char_length(buyer_email) <= 200)
);

-- Статусы заказа с заделом под реальную оплату.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('pending', 'paid_test', 'paid', 'cancelled', 'refunded'));
comment on column public.orders.status is 'paid_test — ТЕСТОВАЯ оплата без денег; paid — настоящая оплата (будущее); pending — ждёт оплаты.';

-- Номер каждого билета, например T-3F9A1C22B0 (печатается на билете, по нему контролёр может найти билет).
alter table public.tickets add column if not exists code text;
update public.tickets set code = 'T-' || upper(encode(extensions.gen_random_bytes(5), 'hex')) where code is null;
alter table public.tickets alter column code set default 'T-' || upper(encode(extensions.gen_random_bytes(5), 'hex'));
alter table public.tickets alter column code set not null;
create unique index if not exists tickets_code_key on public.tickets (code);

-- Вход по билету.
alter table public.tickets add column if not exists used_at timestamptz;
alter table public.tickets add column if not exists used_by uuid references auth.users (id) on delete set null;

-- ───────────────────────── платежи (задел) ─────────────────────────
-- Каждая оплата заказа — строка здесь. Сейчас только provider = 'test'.
-- Настоящую оплату подтверждает сервер платёжной системы (через Edge Function с секретным ключом),
-- а не браузер: функция confirm_payment недоступна сайту.

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  provider text not null check (provider in ('test', 'kaspi', 'halyk', 'cloudpayments', 'stripe')),
  amount int not null check (amount >= 0),
  currency text not null default 'KZT',
  status text not null check (status in ('pending', 'paid', 'failed', 'refunded')),
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index if not exists payments_order_idx on public.payments (order_id);
alter table public.payments enable row level security;
drop policy if exists payments_admin on public.payments;
create policy payments_admin on public.payments for select to authenticated using ((select public.is_admin()));
grant select on public.payments to authenticated;

-- Для будущей платёжной системы: отметить оплату. Вызывает только сервер (service_role).
create or replace function public.confirm_payment(p_order uuid, p_provider text, p_ref text, p_amount int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments set status = 'paid', provider_ref = p_ref, updated_at = now()
  where order_id = p_order and provider = p_provider and status = 'pending' and amount = p_amount;
  if not found then raise exception 'payment_not_found' using errcode = 'P0001'; end if;
  update public.orders set status = 'paid' where id = p_order and status = 'pending';
end $$;

-- Тестовая оплата: свои действующие брони → заказ, билеты и запись о тестовом платеже. Денег не списывает.
-- (Прежняя функция, дополнена: почта по желанию, запись в payments.)
create or replace function public.checkout_test(p_name text, p_phone text, p_email text)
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
  values (v_code, uid, trim(p_name), trim(p_phone), nullif(lower(trim(coalesce(p_email, ''))), ''), v_total)
  returning id into v_order;

  insert into public.payments (order_id, provider, amount, status, provider_ref)
  values (v_order, 'test', v_total, 'paid', 'TEST-' || v_code);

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

-- ───────────────────────── контроль входа ─────────────────────────
-- QR-код билета: KAISAR1:<qr_token> (32 знака, случайные 128 бит, хранятся только в базе).
-- Подделать нельзя: билет действителен, только если такой токен есть в базе.
-- Повторный вход невозможен: проверка и отметка «использован» — одна операция с блокировкой строки.

create table if not exists public.ticket_scans (
  id bigint generated always as identity primary key,
  ticket_id uuid references public.tickets (id) on delete set null,
  match_id text references public.matches (id) on delete set null,
  result text not null check (result in ('ok', 'already_used', 'not_found', 'cancelled', 'wrong_match', 'match_cancelled')),
  scanned_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ticket_scans_match_idx on public.ticket_scans (match_id, created_at desc);
alter table public.ticket_scans enable row level security;
drop policy if exists ticket_scans_admin on public.ticket_scans;
create policy ticket_scans_admin on public.ticket_scans for select to authenticated using ((select public.is_admin()));
grant select on public.ticket_scans to authenticated;

-- Проверить билет на входе. p_code — содержимое QR-кода или номер билета (T-…), p_match — матч на входе.
create or replace function public.scan_ticket(p_code text, p_match text)
returns table (result text, ticket_code text, seat_id text, sector_id text, row_no int, seat_no int,
               holder text, match_id text, used_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_in text := upper(trim(coalesce(p_code, '')));
  v_token text;
  t record;
  v_res text;
  v_mstatus text;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_in) > 300 then v_in := ''; end if;
  v_token := lower(substring(v_in from '([0-9A-F]{32})'));

  select tk.*, s.sector_id as sec, s.row_no as r, s.seat_no as n, o.buyer_name as holder_name, o.status as ostatus
  into t
  from public.tickets tk
  join public.seats s on s.id = tk.seat_id
  join public.orders o on o.id = tk.order_id
  where (v_token is not null and tk.qr_token = v_token)
     or (v_token is null and v_in ~ '^T-[0-9A-F]{10}$' and tk.code = v_in)
  for update of tk;

  if t.id is null then
    insert into public.ticket_scans (ticket_id, match_id, result, scanned_by) values (null, p_match, 'not_found', auth.uid());
    return query select 'not_found'::text, null::text, null::text, null::text, null::int, null::int, null::text, null::text, null::timestamptz;
    return;
  end if;

  select m.status into v_mstatus from public.matches m where m.id = t.match_id;
  if t.status = 'cancelled' or t.ostatus in ('cancelled', 'refunded', 'pending') then v_res := 'cancelled';
  elsif v_mstatus = 'cancelled' then v_res := 'match_cancelled';
  elsif p_match is not null and t.match_id <> p_match then v_res := 'wrong_match';
  elsif t.status = 'used' then v_res := 'already_used';
  else
    update public.tickets set status = 'used', used_at = now(), used_by = auth.uid() where id = t.id;
    t.used_at := now();
    v_res := 'ok';
  end if;

  insert into public.ticket_scans (ticket_id, match_id, result, scanned_by) values (t.id, coalesce(p_match, t.match_id), v_res, auth.uid());
  -- имя показываем контролёру для сверки с документом; телефон и почта не показываются
  return query select v_res, t.code, t.seat_id, t.sec, t.r, t.n, t.holder_name, t.match_id, t.used_at;
end $$;

-- Сколько уже вошло на матч (для экрана контролёра).
create or replace function public.gate_counts(p_match text)
returns table (sold int, entered int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select
    count(*) filter (where tk.status in ('valid', 'used'))::int,
    count(*) filter (where tk.status = 'used')::int
  from public.tickets tk where tk.match_id = p_match;
end $$;

-- ───────────────────────── посещаемость (админ-панель) ─────────────────────────

create or replace function public.admin_attendance(p_match text)
returns table (stand text, sold int, entered int, revenue bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select left(tk.seat_id, 1),
      count(*) filter (where tk.status in ('valid', 'used'))::int,
      count(*) filter (where tk.status = 'used')::int,
      coalesce(sum(tk.price) filter (where tk.status in ('valid', 'used')), 0)::bigint
    from public.tickets tk where tk.match_id = p_match
    group by 1 order by 1;
end $$;

-- Вход по 15 минут (для графика) и итоги проверок.
create or replace function public.admin_scan_timeline(p_match text)
returns table (slot timestamptz, ok int, rejected int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select date_bin('15 minutes', sc.created_at, timestamptz '2000-01-01'),
      count(*) filter (where sc.result = 'ok')::int,
      count(*) filter (where sc.result <> 'ok')::int
    from public.ticket_scans sc where sc.match_id = p_match
    group by 1 order by 1;
end $$;

-- ───────────────────────── права на функции ─────────────────────────

revoke all on function public.is_staff() from public;
revoke all on function public.my_role() from public;
revoke all on function public.admin_set_role_by_email(text, text) from public, anon;
revoke all on function public.admin_staff() from public, anon;
revoke all on function public.confirm_payment(uuid, text, text, int) from public, anon, authenticated;
revoke all on function public.scan_ticket(text, text) from public, anon;
revoke all on function public.gate_counts(text) from public, anon;
revoke all on function public.admin_attendance(text) from public, anon;
revoke all on function public.admin_scan_timeline(text) from public, anon;

grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.admin_set_role_by_email(text, text) to authenticated;
grant execute on function public.admin_staff() to authenticated;
grant execute on function public.scan_ticket(text, text) to authenticated;
grant execute on function public.gate_counts(text) to authenticated;
grant execute on function public.admin_attendance(text) to authenticated;
grant execute on function public.admin_scan_timeline(text) to authenticated;
-- confirm_payment — только сервер (service_role), сайту недоступна
grant execute on function public.confirm_payment(uuid, text, text, int) to service_role;
