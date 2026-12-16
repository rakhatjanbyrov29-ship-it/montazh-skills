-- Проверка четвёртого SQL-файла (билеты и контроль входа) на ЛОКАЛЬНОЙ копии базы.
-- Запускается после stage3_test.sql и stage3_admin_test.sql. Только вымышленные данные.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'gate1@example.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'gate2@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';
update public.matches set status = 'on_sale', kickoff = now() + interval '20 days' where id in ('m3', 'm5');
select t.ok((select count(*) from public.tickets where code ~ '^T-[0-9A-F]{10}$') = (select count(*) from public.tickets), 'старым билетам выданы номера');

-- ── покупка: имя и телефон, почта по желанию ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.release_seats();
select t.ok((select count(*) from public.hold_seats('m3', array['A1-R01-S01', 'A1-R01-S02'])) = 2, 'зритель забронировал 2 места');
select t.ok((select count(*) from public.checkout_test('Тест Сатып Алушы', '+7 7000000001', '')) = 1, 'заказ без почты оформлен');
select t.ok((select buyer_email is null from public.orders where id = (select order_id from public.tickets where seat_id = 'A1-R01-S01' and match_id = 'm3')), 'почта не обязательна');
select t.ok((select count(distinct code) from public.tickets where match_id = 'm3') = 2, 'у каждого билета свой номер');
select t.ok((select count(distinct qr_token) from public.tickets where match_id = 'm3') = 2, 'у каждого билета свой QR-токен');
select t.ok((select count(*) from public.payments) = 0, 'зритель не видит платежи');
select t.expect_error($q$select public.confirm_payment(gen_random_uuid(), 'test', 'x', 1)$q$, 'permission denied');
select t.expect_error($q$select * from public.scan_ticket('KAISAR1:00000000000000000000000000000000', 'm3')$q$, 'forbidden');
select t.expect_error($q$select public.admin_set_role_by_email('fan1@example.com', 'controller')$q$, 'forbidden');
select t.expect_error($q$update public.tickets set status = 'used'$q$, 'permission denied');
select t.ok((select count(*) from public.ticket_scans) = 0, 'зритель не видит журнал проверок');
commit;

begin;
set local role anon;
select t.expect_error($q$select * from public.scan_ticket('x', 'm3')$q$, 'permission denied');
select t.expect_error($q$select * from public.admin_attendance('m3')$q$, 'permission denied');
commit;

-- ── администратор назначает контролёров ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select t.ok(public.admin_set_role_by_email('GATE1@example.com', 'controller'), 'контролёр назначен по почте');
select t.ok(public.admin_set_role_by_email('gate2@example.com', 'controller'), 'второй контролёр назначен');
select t.ok(not public.admin_set_role_by_email('nobody@example.com', 'controller'), 'несуществующая почта — понятный отказ');
select t.expect_error($q$select public.admin_set_role_by_email('gate1@example.com', 'superuser')$q$, 'bad_request');
select t.ok((select count(*) from public.admin_staff() where role = 'controller') = 2, 'список сотрудников');
select t.ok((select count(*) from public.payments where provider = 'test' and status = 'paid') >= 1, 'администратор видит тестовые платежи');
commit;

-- ── контроль входа ──
create temp table qr as select code, qr_token, seat_id from public.tickets where match_id = 'm3' order by seat_id;
grant select on qr to authenticated;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select t.ok(public.is_staff() and public.my_role() = 'controller', 'контролёр распознан');
select t.ok((select result from public.scan_ticket('KAISAR1:' || (select qr_token from qr limit 1), 'm3')) = 'ok', 'первый вход — разрешён');
select t.ok((select result from public.scan_ticket('KAISAR1:' || (select qr_token from qr limit 1), 'm3')) = 'already_used', 'повторный вход — отказ');
select t.ok((select used_at is not null from public.scan_ticket('KAISAR1:' || (select qr_token from qr limit 1), 'm3')), 'контролёр видит время первого входа');
select t.ok((select result from public.scan_ticket('KAISAR1:' || (select qr_token from qr offset 1 limit 1), 'm5')) = 'wrong_match', 'билет на другой матч — отказ');
select t.ok((select result from public.scan_ticket('KAISAR1:0123456789abcdef0123456789abcdef', 'm3')) = 'not_found', 'поддельный QR — отказ');
select t.ok((select result from public.scan_ticket('KAISAR-ARENA|TEST|KA-1|<script>', 'm3')) = 'not_found', 'мусор вместо QR — отказ');
select t.ok((select result from public.scan_ticket((select lower(code) from qr offset 1 limit 1), 'm3')) = 'ok', 'вход по номеру билета (если QR не читается)');
select t.ok((select holder from public.scan_ticket((select code from qr offset 1 limit 1), 'm3')) = 'Тест Сатып Алушы', 'контролёр видит имя для сверки');
select t.ok((select row(sold, entered)::text from public.gate_counts('m3')) = '(2,2)', 'счётчик входа: 2 из 2');
select t.expect_error($q$select * from public.admin_attendance('m3')$q$, 'forbidden');
select t.ok((select count(*) from public.orders) = 0, 'контролёр не видит заказы и телефоны');
commit;

-- отменённый билет не проходит
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select public.release_seats();
select t.ok((select count(*) from public.hold_seats('m3', array['A1-R02-S01'])) = 1, 'второй зритель забронировал место');
select t.ok((select count(*) from public.checkout_test('Тест Екінші', '+77000000002', 'test2@example.com')) = 1, 'второй заказ');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select public.admin_cancel_ticket((select id from public.tickets where match_id = 'm3' and seat_id = 'A1-R02-S01'));
select t.ok((select result from public.scan_ticket((select 'KAISAR1:' || qr_token from public.tickets where match_id = 'm3' and seat_id = 'A1-R02-S01'), 'm3')) = 'cancelled', 'отменённый билет — отказ');
select t.ok((select row(stand, sold, entered)::text from public.admin_attendance('m3')) = '(A,2,2)', 'посещаемость: трибуна A — продано 2, вошло 2');
select t.ok((select sum(ok) from public.admin_scan_timeline('m3')) = 2 and (select sum(rejected) from public.admin_scan_timeline('m3')) >= 4, 'журнал проверок: 2 входа и отказы');
select t.ok((select count(*) from public.ticket_scans where result = 'already_used') = 3, 'все 3 повторные попытки записаны в журнал');
commit;

select t.ok(not has_function_privilege('authenticated', 'public.confirm_payment(uuid,text,text,integer)', 'execute'), 'подтверждение оплаты недоступно сайту');
select t.ok(not has_function_privilege('anon', 'public.scan_ticket(text,text)', 'execute'), 'гость не проверяет билеты');
select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');

\echo 'ПРОВЕРКИ БИЛЕТОВ ПРОЙДЕНЫ'
