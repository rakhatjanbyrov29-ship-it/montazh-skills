-- Проверка третьего SQL-файла (админ-панель) на ЛОКАЛЬНОЙ копии базы. Запускается после stage3_test.sql.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';
update public.profiles set role = 'fan' where id <> '00000000-0000-0000-0000-0000000000ad';
-- матч для проверок: будущий, в продаже
update public.matches set status = 'on_sale', kickoff = now() + interval '30 days', price_factor = 1 where id = 'm2';
delete from public.price_overrides;
update public.zone_prices set base_price = 3000 where zone = 'general';

-- ── гость и зритель: ничего админского ──
begin;
set local role anon;
select t.ok((select count(*) from public.sector_prices) >= 0, 'гость читает цены секторов');
select t.expect_error($q$select public.admin_close_seats(array['m2'], 'A1', null, null, true)$q$, 'permission denied');
select t.expect_error($q$select * from public.admin_seat_stats('m2')$q$, 'permission denied');
select t.expect_error($q$insert into public.sector_prices values ('A1', 1)$q$, 'permission denied');
commit;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select t.expect_error($q$select public.admin_close_seats(array['m2'], 'A1', null, null, true)$q$, 'forbidden');
select t.expect_error($q$select * from public.admin_seat_stats('m2')$q$, 'forbidden');
select t.expect_error($q$insert into public.sector_prices values ('A1', 1)$q$, 'row-level security');
select t.expect_error($q$insert into public.teams (id, name_kk, name_ru, name_en, short) values ('x-team','X','X','X','XX')$q$, 'row-level security');
select t.expect_error($q$insert into public.players (team_id, full_name, position) values ('kaisar','X','FW')$q$, 'row-level security');
update public.teams set name_ru = 'взлом' where id = 'tobol';
select t.ok((select name_ru from public.teams where id = 'tobol') = 'Тобол', 'зритель не меняет команды');
commit;

-- ── администратор ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';

-- команды и логотипы
insert into public.teams (id, name_kk, name_ru, name_en, short, color, ink, logo_url)
values ('zhetysu', 'Жетісу', 'Жетысу', 'Zhetysu', 'ZHE', '#ffcc00', '#000000', 'data:image/webp;base64,UklGRg==');
select t.ok((select logo_url from public.teams where id = 'zhetysu') like 'data:image/webp%', 'администратор добавил команду с логотипом');
select t.expect_error($q$update public.teams set logo_url = 'javascript:alert(1)' where id = 'zhetysu'$q$, 'check constraint');
select t.expect_error($q$update public.teams set logo_url = 'data:text/html;base64,PGI+' where id = 'zhetysu'$q$, 'check constraint');
update public.teams set logo_url = 'https://example.com/logo.png', color = '#123456' where id = 'zhetysu';
select t.ok((select color from public.teams where id = 'zhetysu') = '#123456', 'администратор изменил команду');
-- игроки и фото
insert into public.players (team_id, full_name, shirt_number, position, photo_url) values ('zhetysu', 'Тест Игрок', 9, 'FW', 'data:image/jpeg;base64,/9j/');
select t.ok((select count(*) from public.players where team_id = 'zhetysu') = 1, 'администратор добавил игрока с фото');
select t.expect_error($q$update public.players set photo_url = 'http://insecure.example/p.jpg' where team_id = 'zhetysu'$q$, 'check constraint');
select t.expect_error($q$delete from public.teams where id = 'tobol'$q$, 'foreign key');
delete from public.teams where id = 'zhetysu';
select t.ok((select count(*) from public.players where team_id = 'zhetysu') = 0, 'удаление команды убирает её игроков');

-- постоянные цены секторов
select t.ok(public.seat_price('m2', 'A3-R10-S05') = 4000, 'цена до изменений: зона 3000 × центр 1.2 × ряд 1.1 → 4000');
insert into public.sector_prices values ('A3', 4000);
select t.ok(public.seat_price('m2', 'A3-R10-S05') = 4500, 'постоянная цена сектора: 4000 × ряд 1.1 → 4500');
select t.ok(public.seat_price('m2', 'A2-R10-S05') = 4000, 'соседний сектор не изменился');
insert into public.price_overrides values ('m2', 'A3', 7000);
select t.ok(public.seat_price('m2', 'A3-R10-S05') = 7000, 'цена на матч главнее постоянной цены сектора');
delete from public.price_overrides where match_id = 'm2' and sector_id = 'A3';

-- закрыть / открыть места
select t.ok(public.admin_close_seats(array['m2'], 'C1', array[1], array[1, 2, 3], true) = 3, 'закрыты 3 отдельных места');
select t.ok(public.admin_close_seats(array['m2'], 'C1', array[2], null, true) = 20, 'закрыт ряд 2 (20 мест)');
select t.ok(public.admin_close_seats(array['m2'], 'C2', null, null, true) = 340, 'закрыт сектор C2 (340 мест)');
select t.ok((select blocked from public.admin_seat_stats('m2') where sector_id = 'C1') = 23, 'статистика: в C1 закрыто 23');
select t.ok(public.admin_close_seats(array['m2'], 'B3', null, null, true) = 760 - 114, 'ложа прессы не закрывается и не считается');
select t.ok(public.admin_close_seats(array['m2'], 'C1', array[1], array[2], false) = 1, 'открыто одно место');
select t.ok(public.admin_close_seats(array['m2'], null, null, null, false) = 22 + 340 + 646, 'открыт весь стадион');
select t.ok(not exists (select 1 from public.seat_locks where match_id = 'm2' and status = 'blocked'), 'закрытых мест не осталось');
commit;

-- зритель бронирует, администратор закрывает сектор: занятое зрителем место не трогается
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select t.ok((select count(*) from public.hold_seats('m2', array['D1-R01-S01'])) = 1, 'зритель забронировал место в D1');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select t.ok(public.admin_close_seats(array['m2'], 'D1', null, null, true) = 339, 'закрыты все свободные места D1, бронь зрителя осталась');
select t.ok((select status from public.seat_locks where match_id = 'm2' and seat_id = 'D1-R01-S01') = 'held', 'бронь зрителя не тронута');
select t.ok((select row(free, held, blocked)::text from public.admin_seat_stats('m2') where sector_id = 'D1') = '(0,1,339)', 'статистика D1: 0 свободно, 1 бронь, 339 закрыто');
select t.ok(public.admin_close_seats(null, 'D1', null, null, false) = 339, 'открыто по всем будущим матчам');
commit;
-- закрытое место нельзя забронировать
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select t.ok(public.admin_close_seats(array['m2'], 'C3', array[1], array[1], true) = 1, 'закрыто место C3-R01-S01');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.release_seats();
select t.expect_error($q$select * from public.hold_seats('m2', array['C3-R01-S01'])$q$, 'seat_taken');
commit;

select t.ok(not has_function_privilege('anon', 'public.admin_close_seats(text[],text,integer[],integer[],boolean)', 'execute'), 'гость не вызывает закрытие мест');
select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');

\echo 'ПРОВЕРКИ АДМИН-ПАНЕЛИ ПРОЙДЕНЫ'
