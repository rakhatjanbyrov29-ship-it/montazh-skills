-- Проверка седьмого этапа (кабинет болельщика, привязка билетов, голосование) на ЛОКАЛЬНОЙ копии базы.
-- Запускается после проверок этапов 3–6. Только вымышленные данные и тестовые аккаунты.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null

insert into auth.users (id, email, is_anonymous) values
  ('00000000-0000-0000-0000-0000000007a1', null, true),
  ('00000000-0000-0000-0000-0000000007a2', null, true),
  ('00000000-0000-0000-0000-0000000007f1', 'fan7a@example.com', false),
  ('00000000-0000-0000-0000-0000000007f2', 'fan7b@example.com', false),
  ('00000000-0000-0000-0000-0000000007f3', 'fan7c@example.com', false),
  ('00000000-0000-0000-0000-0000000007b1', null, true),
  ('00000000-0000-0000-0000-0000000007b2', null, true),
  ('00000000-0000-0000-0000-0000000007b3', null, true),
  ('00000000-0000-0000-0000-0000000007b4', null, true);

-- покупки двух анонимных покупателей (как после обычной покупки без регистрации)
create temp table seat7 as select id from public.seats s
  where not exists (select 1 from public.tickets t where t.match_id = 'm2' and t.seat_id = s.id and t.status <> 'cancelled') order by id limit 2;
with o as (insert into public.orders (code, user_id, buyer_name, buyer_phone, buyer_email, total)
  values ('KA-TEST7001', '00000000-0000-0000-0000-0000000007a1', 'Тест Бірінші', '+77001112201', null, 3000) returning id)
insert into public.tickets (order_id, user_id, match_id, seat_id, price)
select o.id, '00000000-0000-0000-0000-0000000007a1', 'm2', (select id from seat7 order by id limit 1), 3000 from o;
with o as (insert into public.orders (code, user_id, buyer_name, buyer_phone, buyer_email, total)
  values ('KA-TEST7002', '00000000-0000-0000-0000-0000000007a2', 'Тест Екінші', '+77001112202', null, 3000) returning id)
insert into public.tickets (order_id, user_id, match_id, seat_id, price)
select o.id, '00000000-0000-0000-0000-0000000007a2', 'm2', (select id from seat7 order by id desc limit 1), 3000 from o;

create temp table tok (v text);
grant select, insert on tok to authenticated, anon;

-- ── привязка с того же устройства ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a1';
insert into tok select public.fan_claim_start();
select t.ok((select char_length(v) from tok) = 48, 'анонимный покупатель получил одноразовый ключ');
select t.expect_error($q$select public.fan_claim_order('KA-TEST7001', '+77001112201')$q$, 'auth_required');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f1';
select t.ok(public.fan_claim_start() is null, 'у зарегистрированного без покупок ключа нет');
select t.ok(public.fan_claim_device('неверный') = 0, 'чужой или неверный ключ ничего не переносит');
select t.ok(public.fan_claim_device((select v from tok)) = 1, 'билет с этого устройства привязан к аккаунту');
select t.ok(public.fan_claim_device((select v from tok)) = 0, 'ключ одноразовый');
select t.ok((select count(*) from public.tickets) = 1 and (select count(*) from public.orders) = 1, 'болельщик видит только свой билет и заказ');
commit;

-- ── привязка по номеру заказа и телефону ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f2';
select t.ok(public.fan_claim_order('KA-TEST7002', '+7 700 111 22 99') ->> 'result' = 'not_found', 'неверный телефон — отказ');
select t.ok(public.fan_claim_order('KA-TEST7002', '+77000000000') ->> 'result' = 'not_found', 'неверный телефон — отказ (2)');
select t.ok(public.fan_claim_order('KA-NOPE0000', '+77001112202') ->> 'result' = 'not_found', 'неверный номер заказа — отказ');
select public.fan_claim_order('KA-NOPE0001', '1'), public.fan_claim_order('KA-NOPE0002', '1');
select t.ok(public.fan_claim_order('KA-TEST7002', '+77001112202') ->> 'result' = 'rate_limited', 'после 5 ошибок за час — пауза даже с верными данными');
select t.ok((select count(*) from public.tickets) = 0, 'подбор не дал доступа к чужому билету');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f3';
select t.ok(public.fan_claim_order(' ka-test7002 ', '8 (700) 111-22-02') ->> 'result' = 'ok', 'верный номер заказа и телефон — билет привязан');
select t.ok(public.fan_claim_order('KA-TEST7002', '+77001112202') ->> 'result' = 'mine', 'повторная привязка — «уже ваш»');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f1';
select t.ok(public.fan_claim_order('KA-TEST7002', '+77001112202') ->> 'result' = 'owned', 'билет зарегистрированного болельщика забрать нельзя');
select t.ok((select count(*) from public.tickets) = 1, 'у первого болельщика по-прежнему один билет');
commit;

-- ── история посещений ──
insert into public.ticket_scans (ticket_id, match_id, result)
select id, match_id, 'ok' from public.tickets where user_id = '00000000-0000-0000-0000-0000000007f1';
insert into public.ticket_scans (ticket_id, match_id, result)
select id, match_id, 'already_used' from public.tickets where user_id = '00000000-0000-0000-0000-0000000007f3';
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f1';
select t.ok((select count(*) from public.my_attendance()) = 1, 'история: матч с успешным сканированием');
select t.ok((select count(*) from public.my_ticket_matches()) = 1, 'матчи своих билетов');
select t.ok((select count(*) from public.ticket_scans) = 0, 'журнал сканирований болельщику не виден');
select t.expect_error($q$update public.profiles set role = 'admin' where id = auth.uid()$q$, 'permission');
select t.ok(t.n($q$update public.profiles set full_name = 'Тест Болельщик', phone = '+77001112201' where id = auth.uid()$q$) = 1, 'болельщик меняет своё имя и телефон');
select t.ok(t.n($q$update public.profiles set full_name = 'Взлом' where id <> auth.uid()$q$) = 0, 'чужие профили менять нельзя');
select t.ok((select count(*) from public.profiles) = 1, 'болельщик видит только свой профиль');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007f3';
select t.ok((select count(*) from public.my_attendance()) = 0, 'повторное сканирование не считается посещением');
commit;
begin;
set local role anon;
select t.expect_error($q$select * from public.my_attendance()$q$, 'permission');
select t.expect_error($q$select public.fan_claim_start()$q$, 'permission');
commit;

-- ── голосование: редактор создаёт ──
create temp table poll7 (id uuid, slug text);
grant select, insert on poll7 to authenticated, anon;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e6';
with x as (insert into public.polls (title_ru, ip_limit) values ('Тест: лучший игрок', 2) returning id, slug)
insert into poll7 select id, slug from x;
insert into public.poll_options (poll_id, player_id, sort)
select (select id from poll7), p.id, row_number() over (order by p.shirt_number)
from public.players p where p.team_id = 'kaisar' and p.shirt_number in (1, 7, 11);
select t.ok((select slug from poll7) ~ '^[a-f0-9]{10}$', 'постоянная ссылка создана автоматически');
select t.ok(public.poll_view((select slug from poll7)) ->> 'status' = 'draft', 'редактор видит черновик');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b1';
select t.ok(public.poll_view((select slug from poll7)) is null, 'черновик не виден болельщикам');
select t.expect_error($q$select public.cast_vote((select slug from poll7), (select player_id from public.poll_options limit 1))$q$, 'poll_not_found|permission');
select t.ok((select count(*) from public.polls) = 0, 'болельщик не читает таблицу голосований напрямую');
commit;
update public.polls set status = 'open', closes_at = now() + interval '1 hour' where id = (select id from poll7);

create temp table opt7 as select o.player_id, p.shirt_number from public.poll_options o join public.players p on p.id = o.player_id
  where o.poll_id = (select id from poll7);
grant select on opt7 to authenticated, anon;

-- ── голосование: голоса ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b1';
set local request.headers = '{"cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1"}';
select t.ok(public.cast_vote((select slug from poll7), (select player_id from opt7 where shirt_number = 11)) ->> 'my_vote' is not null, 'голос одним нажатием принят');
select t.expect_error($q$select public.cast_vote((select slug from poll7), (select player_id from opt7 where shirt_number = 7))$q$, 'already_voted');
select t.ok((public.poll_view((select slug from poll7)) ->> 'total') is null, 'промежуточные итоги скрыты');
select t.ok((public.poll_view((select slug from poll7)) -> 'options' -> 0 ->> 'votes') is null, 'голоса по игрокам скрыты');
select t.expect_error($q$select * from public.poll_votes$q$, 'permission');
select t.expect_error($q$insert into public.poll_votes (poll_id, player_id, voter) values ((select id from poll7), (select player_id from opt7 limit 1), auth.uid())$q$, 'permission');
select t.expect_error($q$select public.poll_stats((select id from poll7))$q$, 'forbidden');
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b2';
select t.expect_error($q$select public.cast_vote((select slug from poll7), gen_random_uuid())$q$, 'bad_option');
set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
select public.cast_vote((select slug from poll7), (select player_id from opt7 where shirt_number = 11));
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b3';
set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
select t.expect_error($q$select public.cast_vote((select slug from poll7), (select player_id from opt7 where shirt_number = 1))$q$, 'ip_limit');
set local request.headers = '{"cf-connecting-ip": "198.51.100.9"}';
select public.cast_vote((select slug from poll7), (select player_id from opt7 where shirt_number = 1));
commit;
begin;
set local role anon;
select t.expect_error($q$select public.cast_vote((select slug from poll7), (select player_id from opt7 limit 1))$q$, 'permission');
select t.ok(public.poll_view((select slug from poll7)) ->> 'status' = 'open', 'гость видит открытое голосование без входа');
commit;

-- ── статистика и защита от накрутки ──
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e6';
select t.ok((public.poll_stats((select id from poll7)) ->> 'total')::int = 3 and (public.poll_stats((select id from poll7)) ->> 'ips')::int = 2, 'статистика: 3 голоса, 2 адреса');
select t.ok(public.poll_void_ip((select id from poll7), (public.poll_stats((select id from poll7)) -> 'top_ips' -> 0 ->> 'ip'), true) = 2, 'голоса с подозрительного адреса аннулированы');
select t.ok((public.poll_stats((select id from poll7)) ->> 'total')::int = 1, 'аннулированные не считаются');
select t.ok(public.poll_void_ip((select id from poll7), (public.poll_stats((select id from poll7)) -> 'top_ips' -> 0 ->> 'ip'), false) = 2, 'аннулирование можно отменить');
update public.polls set closes_at = now() - interval '1 second' where id = (select id from poll7);
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b4';
select t.expect_error($q$select public.cast_vote((select slug from poll7), (select player_id from opt7 limit 1))$q$, 'poll_closed');
select t.ok(public.poll_view((select slug from poll7)) ->> 'status' = 'closed' and (public.poll_view((select slug from poll7)) ->> 'total') is null, 'время вышло: закрыто, итоги ждут публикации');
commit;
update public.polls set results_published = true where id = (select id from poll7);
begin;
set local role anon;
select t.ok((public.poll_view((select slug from poll7)) ->> 'total')::int = 3, 'опубликованные итоги видны всем');
select t.ok((select max((o ->> 'votes')::int) from jsonb_array_elements(public.poll_view((select slug from poll7)) -> 'options') o) = 2, 'победитель: 2 голоса');
commit;

-- ── повторный запуск миграции безопасен ──
set client_min_messages = warning;
\i migrations/20261221000100_stage7_fan.sql
reset client_min_messages;
\o /dev/null
select t.ok((select count(*) from public.poll_votes where poll_id = (select id from poll7)) = 3, 'повторный запуск не трогает голоса');
select t.ok((select count(*) from public.app_secrets) = 1, 'соль одна и не меняется');
select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), 'RLS включён на всех таблицах');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'], false)
), 'у всех security definer функций пустой search_path');
select t.ok(not has_table_privilege('anon', 'public.app_secrets', 'select') and not has_table_privilege('authenticated', 'public.app_secrets', 'select'), 'соль никому не доступна');

\echo 'ПРОВЕРКИ ЭТАПА 7 ПРОЙДЕНЫ'
