-- Проверка шестого SQL-файла (матч-центр, таблица, состав, роль редактора) на ЛОКАЛЬНОЙ копии базы.
-- Запускается после проверок этапов 3–5. Только вымышленные данные и тестовые аккаунты.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e6', 'editor6@example.com'),
  ('00000000-0000-0000-0000-0000000000f6', 'fan6@example.com');

-- сколько строк изменил запрос (RLS молча пропускает чужие строки)
create or replace function t.n(q text) returns int language plpgsql as $$
declare c int;
begin execute 'with x as (' || q || ' returning 1) select count(*) from x' into c; return c; end $$;
grant execute on function t.n(text) to anon, authenticated;

-- ── начальные данные ──
select t.ok((select count(*) from public.players where team_id = 'kaisar' and active and first_en is not null) = 13, 'состав: 13 футболистов «Кайсара»');
select t.ok((select count(*) from public.players where team_id = 'kaisar' and first_en is not null and born is not null and pos_code is not null) = 13, 'состав: имена на трёх языках, даты, позиции');
select t.ok((select other_pos from public.players where team_id = 'kaisar' and shirt_number = 11) = '{lam,am}', 'состав: другие позиции');
select t.ok((select count(*) from public.tournament_teams where tournament_id = 'kpl-2026' and not excluded) = 16, 'турнир: 16 клубов КПЛ-2026');
select t.ok(exists (select 1 from public.tournament_teams where tournament_id = 'kpl-2026' and team_id = 'taraz' and excluded), 'турнир: Тараз исключён, строка сохранена');
select t.ok(exists (select 1 from public.teams where id = 'taraz'), 'турнир: команда Тараз не удалена');
select t.ok(jsonb_array_length(public.sports_snapshot() -> 'tteams') = 16, 'снимок: 16 участников');
select t.ok(not (public.sports_snapshot() -> 'tteams') @> '[["kpl-2026", "taraz"]]', 'снимок: Тараза нет в таблице');
select t.ok((select count(*) from public.fixtures) = 0, 'результаты не выдуманы: матчей нет');

-- ── администратор назначает редактора ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
select t.ok(public.admin_set_role_by_email('editor6@example.com', 'editor'), 'редактор назначен по почте');
select t.ok((select count(*) from public.admin_staff() where role = 'editor') = 1, 'редактор в списке сотрудников');
commit;

-- ── редактор ведёт матч ──
create temp table fx (id uuid);
grant select, insert on fx to authenticated, anon;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e6';
select t.ok(public.is_editor() and not public.is_admin() and not public.is_staff() and public.my_role() = 'editor', 'редактор распознан, он не админ и не контролёр');
with x as (insert into public.fixtures (tournament_id, round, home_team_id, away_team_id, kickoff)
  values ('kpl-2026', '1', 'kaisar', 'tobol', now()) returning id) insert into fx select id from x;
select t.ok((select version from public.fixtures where id = (select id from fx)) = 1, 'матч создан, версия 1');
update public.fixtures set status = 'live', period = '1h', clock_start = now(), home_formation = '4-4-2', away_formation = '4-3-3' where id = (select id from fx);
insert into public.fixture_events (fixture_id, kind, side, minute, player, player2) values
  ((select id from fx), 'goal', 'home', 12, 'Тест Бір', 'Тест Екі'),
  ((select id from fx), 'own_goal', 'home', 30, 'Тест Үш', ''),
  ((select id from fx), 'pen_goal', 'home', 44, 'Тест Төрт', ''),
  ((select id from fx), 'pen_miss', 'away', 50, 'Тест Бес', ''),
  ((select id from fx), 'yellow', 'away', 51, 'Тест Алты', ''),
  ((select id from fx), 'sub', 'home', 60, 'Тест Жеті', 'Тест Бір');
select t.ok((select (home_score, away_score) = (2, 1) from public.fixtures where id = (select id from fx)), 'счёт посчитан из событий (автогол — сопернику, незабитый пенальти — нет)');
delete from public.fixture_events where fixture_id = (select id from fx) and minute = 44;
select t.ok((select (home_score, away_score) = (1, 1) from public.fixtures where id = (select id from fx)), 'удаление гола уменьшает счёт');
insert into public.fixture_stats values ((select id from fx), 'home', 55, 10, 4, 5, 2, 9), ((select id from fx), 'away', 45, 7, 3, 2, 1, 12);
insert into public.fixture_lineups (fixture_id, side, slot, number, name) values ((select id from fx), 'home', 0, 1, 'Тест Қақпашы');
select t.ok((select version from public.fixtures where id = (select id from fx)) >= 10, 'каждое изменение поднимает версию матча');
update public.players set born = '1995-10-28' where team_id = 'kaisar' and shirt_number = 1;
update public.teams set color = '#123456' where id = 'elimai';
insert into public.teams (id, name_kk, name_ru, name_en, short) values ('test-six', 'Тест', 'Тест', 'Test', 'TST');
insert into public.tournament_teams values ('kpl-2026', 'test-six');
insert into public.standing_adjustments (tournament_id, team_id, points, reason) values ('kpl-2026', 'test-six', -3, 'тест');
select t.ok(t.n($q$delete from public.teams where id = 'test-six'$q$) = 0, 'редактор не удаляет команды');
select t.expect_error($q$update public.fixtures set status = 'live', confirmed = true where id = (select id from fx)$q$, 'check');
-- доступа к деньгам и покупателям нет
select t.ok((select count(*) from public.orders) = 0, 'редактор не видит заказы');
select t.ok((select count(*) from public.tickets) = 0, 'редактор не видит билеты');
select t.ok((select count(*) from public.payments) = 0, 'редактор не видит платежи');
select t.ok((select count(*) from public.profiles) = 1, 'редактор видит только свой профиль');
select t.ok((select count(*) from public.ticket_scans) = 0, 'редактор не видит журнал входов');
select t.expect_error($q$select * from public.admin_staff()$q$, 'forbidden');
select t.expect_error($q$select public.admin_set_role_by_email('fan6@example.com', 'admin')$q$, 'forbidden');
select t.expect_error($q$select * from public.admin_attendance('m3')$q$, 'forbidden');
select t.expect_error($q$select * from public.scan_ticket('x', 'm3')$q$, 'forbidden');
select t.expect_error($q$update public.profiles set role = 'admin'$q$, 'permission denied');
select t.ok(t.n($q$update public.zone_prices set base_price = 1$q$) = 0, 'редактор не меняет цены');
select t.ok(t.n($q$update public.matches set price_factor = 9$q$) = 0, 'редактор не меняет продажу билетов');
commit;

-- ── зритель и гость: только чтение ──
begin;
set local role anon;
select t.ok(jsonb_array_length(public.sports_snapshot() -> 'fixtures') = 1, 'гость: матч виден в снимке');
select t.ok(public.sports_snapshot() -> 'fixtures' -> 0 ->> 'home_score' = '1', 'гость: счёт в снимке');
select t.ok(public.sports_snapshot()::text !~ 'source|external_id', 'снимок без служебных полей');
select t.ok(jsonb_array_length(public.fixture_live((select id from fx), 0) -> 'events') = 5, 'гость: события матча');
select t.ok(jsonb_array_length(public.fixture_live((select id from fx), 0) -> 'stats') = 2, 'гость: статистика');
select t.ok(public.fixture_live((select id from fx), (select version from public.fixtures where id = (select id from fx))) is null, 'опрос без изменений — пустой ответ');
select t.ok(public.sports_rev() > 0, 'метка изменений доступна');
select t.ok((select count(*) from public.players where team_id = 'kaisar' and first_en is not null) = 13, 'гость видит состав');
select t.expect_error($q$insert into public.fixture_events (fixture_id, kind, side, minute) values ((select id from fx), 'goal', 'home', 1)$q$, 'permission denied');
select t.expect_error($q$update public.fixtures set home_score = 9$q$, 'permission denied');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f6';
select t.ok(not public.is_editor(), 'зритель не редактор');
select t.ok(t.n($q$update public.fixtures set home_score = 9$q$) = 0, 'зритель не меняет счёт');
select t.expect_error($q$insert into public.fixture_events (fixture_id, kind, side, minute) values ((select id from fx), 'goal', 'home', 1)$q$, 'row-level security');
select t.ok(t.n($q$update public.players set full_name = 'x'$q$) = 0, 'зритель не меняет игроков');
select t.ok(t.n($q$delete from public.standing_adjustments$q$) = 0, 'зритель не меняет таблицу');
commit;

-- ── подтверждение результата ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e6';
update public.fixtures set status = 'finished', period = null, clock_start = null, confirmed = true where id = (select id from fx);
select t.ok((select confirmed from public.fixtures where id = (select id from fx)), 'результат подтверждён');
delete from public.fixtures where id = (select id from fx);
delete from public.standing_adjustments where team_id = 'test-six';
delete from public.tournament_teams where team_id = 'test-six';
commit;
delete from public.teams where id = 'test-six';
update public.players set born = '1995-10-27' where team_id = 'kaisar' and shirt_number = 1;
update public.teams set color = '#3a3d44' where id = 'elimai';

-- ── повторный запуск миграции безопасен ──
set client_min_messages = warning;
\i migrations/20261219000100_stage6_sports.sql
\i migrations/20261220000100_stage6_kpl16.sql
reset client_min_messages;
\o /dev/null
select t.ok((select count(*) from public.players where team_id = 'kaisar' and active) = (select count(*) from public.players where team_id = 'kaisar' and active and first_en is not null) + 1, 'повторный запуск не дублирует игроков');
select t.ok(jsonb_array_length(public.sports_snapshot() -> 'tteams') = 16 and exists (select 1 from public.tournament_teams where team_id = 'taraz' and excluded), 'повторный запуск: 16 клубов, Тараз исключён');

select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');

\echo 'ПРОВЕРКИ ЭТАПА 6 ПРОЙДЕНЫ'
