-- Проверка этапа 3 на ЛОКАЛЬНОЙ копии базы (не на рабочем Supabase).
-- Запуск: см. supabase/tests/run-local.sh. Любая ошибка проверки останавливает скрипт.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

create schema if not exists t;
grant usage on schema t to anon, authenticated;
-- ожидаем ошибку с текстом pattern (выполняется с правами текущей роли)
create or replace function t.expect_error(q text, pattern text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'ОЖИДАЛАСЬ ошибка "%", но запрос прошёл: %', pattern, q;
exception when others then
  if sqlerrm like 'ОЖИДАЛАСЬ%' then raise; end if;
  if sqlerrm !~* pattern then raise exception 'ошибка "%" вместо "%" в: %', sqlerrm, pattern, q; end if;
end $$;
grant execute on function t.expect_error(text, text) to anon, authenticated;
create or replace function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'ПРОВАЛ: %', msg; end if;
  raise notice 'ок: %', msg;
end $$;
grant execute on function t.ok(boolean, text) to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'fan1@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'fan2@example.com'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@example.com');
select t.ok((select count(*) from public.profiles) = 3, 'профили создаются автоматически при регистрации');
select t.ok((select bool_and(role = 'fan') from public.profiles), 'новый пользователь — роль fan');

-- ── гость (anon) ──
begin;
set local role anon;
select t.ok((select count(*) from public.seats) = 11000, 'гость видит 11 000 мест');
select t.ok((select count(*) from public.matches) = 5, 'гость видит матчи');
select t.expect_error('select * from public.orders', 'permission denied');
select t.expect_error('select * from public.seat_holds', 'permission denied');
select t.expect_error('select * from public.profiles', 'permission denied');
select t.expect_error($q$select * from public.hold_seats('m1', array['A3-R05-S12'])$q$, 'permission denied');
select t.expect_error($q$insert into public.seat_locks values ('m1','A3-R05-S12','sold',null)$q$, 'permission denied');
commit;

-- ── зритель 1 бронирует ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select t.ok((select count(*) from public.hold_seats('m1', array['A3-R05-S12', 'A3-R05-S13'])) = 2, 'зритель 1 забронировал 2 места');
select t.ok((select bool_and(expires_at between now() + interval '9 min 50 s' and now() + interval '10 min 10 s') from public.my_holds()), 'бронь на 10 минут');
select t.ok((select price from public.my_holds() where seat_id = 'A3-R05-S12') = public.seat_price('m1', 'A3-R05-S12'), 'цена брони считается на сервере');
select t.ok((select count(*) from public.hold_seats('m1', array['A3-R05-S14'])) = 1, 'добавил третье место');
select t.ok((select count(distinct expires_at) from public.my_holds()) = 1, 'все места корзины истекают одновременно');
select t.expect_error($q$select * from public.hold_seats('m1', array['A3-R06-S01','A3-R06-S02','A3-R06-S03','A3-R06-S04'])$q$, 'limit');
select t.expect_error($q$select * from public.hold_seats('m1', array['B3-R18-S01'])$q$, 'seat_taken');
select t.expect_error($q$select * from public.hold_seats('m1', array['X9-R01-S01'])$q$, 'seat_taken');
select t.expect_error($q$select * from public.hold_seats('m1', array['1','2','3','4','5','6','7'])$q$, 'bad_request');
select t.expect_error($q$insert into public.seat_locks values ('m1','A1-R01-S01','sold',null)$q$, 'permission denied');
select t.expect_error($q$delete from public.seat_locks$q$, 'permission denied');
select t.expect_error($q$update public.profiles set role = 'admin'$q$, 'permission denied');
update public.profiles set full_name = 'Зритель Один';
select t.ok((select full_name from public.profiles where id = auth.uid()) = 'Зритель Один', 'своё имя менять можно');
select t.expect_error($q$select public.set_user_role('00000000-0000-0000-0000-0000000000a1', 'admin')$q$, 'forbidden');
select t.expect_error($q$insert into public.matches (home_team_id, away_team_id, kickoff) values ('kaisar','tobol', now() + interval '9 days')$q$, 'row-level security');
with u as (update public.zone_prices set base_price = 1 returning 1) select t.ok((select count(*) from u) = 0, 'зритель не может менять цены');
commit;

-- ── зритель 2: защита от двойной брони и чужих данных ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select t.expect_error($q$select * from public.hold_seats('m1', array['A3-R05-S12'])$q$, 'seat_taken');
select t.expect_error($q$select * from public.hold_seats('m1', array['A3-R07-S01', 'A3-R05-S13'])$q$, 'seat_taken');
select t.ok(not exists (select 1 from public.seat_locks where match_id = 'm1' and seat_id = 'A3-R07-S01'), 'всё или ничего: свободное место не осталось занятым');
select t.ok((select count(*) from public.seat_locks where match_id = 'm1') = 3, 'чужие брони видны как занятые места');
select t.ok((select count(*) from public.seat_holds) = 0, 'кто держит бронь — не виден');
select t.ok((select count(*) from public.profiles) = 1, 'чужие профили не видны');
select t.ok((select release_seats from public.release_seats('m1', array['A3-R05-S12'])) = 0, 'чужую бронь снять нельзя');
select t.ok((select count(*) from public.hold_seats('m2', array['A3-R05-S12'])) = 1, 'то же место на другой матч свободно');
commit;

-- ── истечение брони ──
update public.seat_locks set expires_at = now() - interval '1 second'
  where match_id = 'm1' and seat_id = 'A3-R05-S14';
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select t.ok((select taken from public.match_availability() where match_id = 'm1') = 2, 'истёкшая бронь не считается занятой');
select t.ok((select count(*) from public.hold_seats('m1', array['A3-R05-S14'])) = 1, 'после 10 минут место может взять другой');
commit;

-- ── тестовая оплата ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select t.ok((select count(*) from public.my_holds()) = 2, 'у зрителя 1 осталось 2 действующих места');
select t.expect_error($q$select * from public.checkout_test('Зритель', '+7 7001234567', 'not-an-email')$q$, 'check constraint');
select t.ok((select total from public.checkout_test('Зритель Один', '+7 7001234567', 'Fan1@Example.com')) =
  public.seat_price('m1', 'A3-R05-S12') + public.seat_price('m1', 'A3-R05-S13'), 'заказ оформлен, сумма = цены сервера');
select t.ok((select count(*) from public.tickets) = 2, 'выданы 2 билета');
select t.ok((select bool_and(length(qr_token) = 32) from public.tickets), 'у билетов уникальный QR-токен');
select t.ok((select count(*) from public.seat_locks where match_id = 'm1' and status = 'sold') = 2, 'места стали «продано»');
select t.ok((select count(*) from public.my_holds()) = 0, 'бронь закрыта после оплаты');
select t.expect_error($q$select * from public.checkout_test('Зритель Один', '+7 7001234567', 'fan1@example.com')$q$, 'hold_expired');
select t.expect_error($q$update public.tickets set status = 'used'$q$, 'permission denied');
commit;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select t.expect_error($q$select * from public.hold_seats('m1', array['A3-R05-S12'])$q$, 'seat_taken');
select t.ok((select count(*) from public.orders) = 0 and (select count(*) from public.tickets) = 0, 'чужие заказы и билеты не видны');
commit;

-- второй рубеж: два билета на одно место невозможны даже в обход функций
select t.expect_error($q$insert into public.tickets (order_id, user_id, match_id, seat_id, price)
  select order_id, user_id, match_id, seat_id, price from public.tickets limit 1$q$, 'tickets_one_per_seat');

-- ── администратор ──
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select t.ok(public.is_admin(), 'администратор распознан');
select t.ok((select count(*) from public.profiles) = 3 and (select count(*) from public.orders) = 1, 'администратор видит профили и заказы');
update public.zone_prices set base_price = 3500 where zone = 'general';
insert into public.price_overrides values ('m2', 'C1', 1500);
select t.ok(public.seat_price('m2', 'C1-R03-S03') = 1500, 'администратор задаёт цену сектора на матч');
insert into public.matches (id, home_team_id, away_team_id, kickoff, status) values ('m6', 'kaisar', 'kairat', now() + interval '30 days', 'draft');
insert into public.players (team_id, full_name, shirt_number, position) values ('kaisar', 'Тестовый Игрок', 10, 'MF');
update public.matches set status = 'closed' where id = 'm4';
select public.set_user_role('00000000-0000-0000-0000-0000000000a2', 'admin');
select public.set_user_role('00000000-0000-0000-0000-0000000000a2', 'fan');
select t.expect_error($q$select public.set_user_role('00000000-0000-0000-0000-0000000000ad', 'fan')$q$, 'cannot_demote_self');
select public.admin_cancel_ticket((select id from public.tickets where seat_id = 'A3-R05-S12'));
select t.ok(not exists (select 1 from public.seat_locks where match_id = 'm1' and seat_id = 'A3-R05-S12'), 'отменённый билет возвращает место в продажу');
commit;

begin;
set local role anon;
select t.ok(not exists (select 1 from public.matches where id = 'm6'), 'черновик матча не виден зрителям');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select t.expect_error($q$select * from public.hold_seats('m4', array['A1-R01-S01'])$q$, 'sales_closed');
select t.ok(not public.is_admin(), 'роль снята администратором');
commit;

-- ── функции: никакого лишнего доступа ──
select t.ok(not has_function_privilege('anon', 'public.release_expired_holds()', 'execute'), 'гость не вызывает служебные функции');
select t.ok(not has_function_privilege('authenticated', 'public.release_expired_holds()', 'execute'), 'зритель не вызывает служебные функции');
select t.ok(not has_function_privilege('anon', 'public.checkout_test(text,text,text)', 'execute'), 'гость не оформляет заказ');
select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');

\echo 'ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ'
