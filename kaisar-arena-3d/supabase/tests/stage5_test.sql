-- Проверка пятого SQL-файла (быстрые запросы и защита от массовых броней) на ЛОКАЛЬНОЙ копии базы.
-- Запускается после проверок этапов 3 и 4. Только вымышленные данные.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e5', 'bot5@example.com');
create temp table free_seat as
  select s.id from public.seats s
  where not s.is_press and not exists (select 1 from public.seat_locks l where l.match_id = 'm3' and l.seat_id = s.id)
  order by s.id limit 2;
grant select on free_seat to anon, authenticated;
create temp table m4_was as select status from public.matches where id = 'm4';
update public.matches set status = 'draft', kickoff = greatest(kickoff, now() + interval '1 day') where id = 'm4';

-- ── каталог одним запросом ──
begin;
set local role anon;
select t.ok(jsonb_array_length(public.public_catalog() -> 'matches') =
  (select count(*) from public.matches where status in ('on_sale', 'closed') and kickoff > now()), 'каталог: те же матчи, что и раньше');
select t.ok(not exists (select 1 from jsonb_array_elements(public.public_catalog() -> 'matches') m where m ->> 'id' = 'm4'), 'каталог: черновик матча не виден');
select t.ok(jsonb_array_length(public.public_catalog() -> 'teams') = (select count(*) from public.teams), 'каталог: все команды');
select t.ok(jsonb_array_length(public.public_catalog() -> 'zones') = 4, 'каталог: цены зон');
select t.ok((select (a ->> 'taken')::int from jsonb_array_elements(public.public_catalog() -> 'avail') a where a ->> 'match_id' = 'm3') =
  (select taken from public.match_availability() where match_id = 'm3'), 'каталог: занятость совпадает');
commit;
update public.matches set status = (select status from m4_was) where id = 'm4';

-- ── карта мест одним запросом ──
insert into public.seat_locks (match_id, seat_id, status, expires_at) values ('m3', (select id from free_seat offset 1 limit 1), 'held', now() - interval '1 minute');
begin;
set local role anon;
select t.ok(public.seat_map('m3') -> 'sold' ? 'A1-R01-S01', 'карта: проданное место отмечено');
select t.ok(jsonb_array_length(public.seat_map('m3') -> 'sold') = (select count(*) from public.seat_locks where match_id = 'm3' and status = 'sold'), 'карта: все проданные места');
select t.ok(not (public.seat_map('m3') -> 'held') ? (select id from free_seat offset 1 limit 1), 'карта: истёкшая бронь не показывается');
select t.ok((select array_agg(k order by k) from jsonb_object_keys(public.seat_map('m3')) k) = array['blocked', 'held', 'sold'], 'карта: только статусы мест');
select t.ok(public.seat_map('m3')::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-', 'карта: нет данных о людях');
commit;
delete from public.seat_locks where match_id = 'm3' and seat_id = (select id from free_seat offset 1 limit 1);

-- ── защита от массовых броней ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e5';
select t.expect_error($q$select * from public.hold_rate$q$, 'permission denied');
do $$ begin
  for i in 1..30 loop
    perform public.hold_seats('m3', array[(select id from free_seat limit 1)]);
    perform public.release_seats('m3', null);
  end loop;
end $$;
select t.ok(true, '30 бронирований подряд — разрешены');
select t.expect_error($q$select * from public.hold_seats('m3', array[(select id from free_seat limit 1)])$q$, 'rate_limited');
commit;
-- прошло 10 минут — снова можно
update public.hold_rate set window_start = now() - interval '11 minutes' where user_id = '00000000-0000-0000-0000-0000000000e5';
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e5';
select t.ok((select count(*) from public.hold_seats('m3', array[(select id from free_seat limit 1)])) = 1, 'через 10 минут бронировать снова можно');
select t.ok(public.release_seats('m3', null) = 1, 'бронь снята');
-- неудачная попытка (место занято) счётчик не увеличивает
select t.expect_error($q$select * from public.hold_seats('m3', array['A1-R01-S01'])$q$, 'seat_taken');
commit;
select t.ok((select n from public.hold_rate where user_id = '00000000-0000-0000-0000-0000000000e5') = 1, 'неудачная попытка не засчитана');

select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');

\echo 'ПРОВЕРКИ ЭТАПА 5 ПРОЙДЕНЫ'
