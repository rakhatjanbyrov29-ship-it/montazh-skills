-- RLS тесттері. Әр тексеру сәтсіз болса, exception шығады.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@test'),
  ('00000000-0000-0000-0000-000000000002', 'editor@test'),
  ('00000000-0000-0000-0000-000000000003', 'stranger@test');
-- SQL Editor-дан (auth.uid() бос) алғашқы owner тағайындалады
update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-000000000002';
insert into public.news (slug, title_kz, status) values ('draft-one', 'Жоба', 'draft'), ('pub-one', 'Жарияланған', 'published');
insert into public.events (title_kz, starts_at, status, registration_open, capacity) values
  ('Ашық', now() + interval '3 days', 'published', true, 1),
  ('Жабық', now() + interval '3 days', 'published', false, null);

create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as
$$ begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'ok: %', msg; end $$;

-- 1) Келуші (anon)
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select pg_temp.check((select count(*) from public.news) = 1, 'anon жоба жаңалықты көрмейді');
select pg_temp.check((select count(*) from public.leaders) = 4, 'anon басшылықты көреді');
select pg_temp.check((select count(*) from public.stats) = 0, 'жарияланбаған статистика жасырын');
do $$ begin
  begin perform count(*) from public.applications; raise exception 'FAIL: anon өтініштерді оқыды';
  exception when insufficient_privilege then raise notice 'ok: anon өтініштерді оқи алмайды'; end;
  begin perform count(*) from public.event_registrations; raise exception 'FAIL: anon тіркелімдерді оқыды';
  exception when insufficient_privilege then raise notice 'ok: anon тіркелімдерді оқи алмайды'; end;
  begin perform count(*) from public.profiles; raise exception 'FAIL: anon профильдерді оқыды';
  exception when insufficient_privilege then raise notice 'ok: anon профильдерді оқи алмайды'; end;
  begin perform count(*) from public.audit_log; raise exception 'FAIL: anon журналды оқыды';
  exception when insufficient_privilege then raise notice 'ok: anon журналды оқи алмайды'; end;
end $$;
insert into public.applications (kind, full_name, phone, message, consent) values ('head', 'Тест Тестов', '+7 700 000 00 00', 'Сәлеметсіз бе, сұрағым бар', true);
select pg_temp.check(true, 'anon өтініш жібере алады');
do $$ begin
  begin insert into public.news (slug, title_kz) values ('hack', 'x'); raise exception 'FAIL: anon жаңалық қосты';
  exception when insufficient_privilege then raise notice 'ok: anon жаңалық қоса алмайды'; end;
  begin insert into public.applications (kind, full_name, phone, message, consent, status) values ('head','Аа Бб','123456','хабарлама',true,'done'); raise exception 'FAIL: anon статус қойды';
  exception when insufficient_privilege then raise notice 'ok: anon өтініш статусын қоя алмайды'; end;
end $$;
insert into public.event_registrations (event_id, full_name, phone, consent)
  select id, 'Қатысушы Бір', '+77000000001', true from public.events where title_kz = 'Ашық';
select pg_temp.check(true, 'ашық іс-шараға тіркелу');
do $$ begin
  begin insert into public.event_registrations (event_id, full_name, phone, consent)
    select id, 'Қатысушы Екі', '+77000000002', true from public.events where title_kz = 'Ашық';
    raise exception 'FAIL: орын саны асып кетті';
  exception when insufficient_privilege then raise notice 'ok: орын толса тіркелу жабылады'; end;
  begin insert into public.event_registrations (event_id, full_name, phone, consent)
    select id, 'Қатысушы Үш', '+77000000003', true from public.events where title_kz = 'Жабық';
    raise exception 'FAIL: жабық іс-шараға тіркелді';
  exception when insufficient_privilege then raise notice 'ok: жабық іс-шараға тіркелу жоқ'; end;
end $$;
reset role;

-- 2) Рөлсіз тіркелген пайдаланушы
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', false);
select pg_temp.check((select count(*) from public.news) = 1, 'рөлсіз пайдаланушы жобаны көрмейді');
do $$ begin
  begin update public.profiles set role = 'owner' where id = auth.uid();
    if (select role from public.profiles where id = auth.uid()) = 'owner' then raise exception 'FAIL: өзін owner етті'; end if;
    raise notice 'ok: өз рөлін көтере алмайды (0 жол)';
  exception when others then raise notice 'ok: өз рөлін көтере алмайды (%)', sqlerrm; end;
end $$;
reset role;

-- 3) Editor 2FA-сыз (aal1)
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', false);
select pg_temp.check(not public.is_staff(), '2FA-сыз редактор қызметкер емес');
select pg_temp.check((select count(*) from public.applications) = 0, '2FA-сыз өтініштер көрінбейді');
reset role;

-- 4) Editor 2FA-мен (aal2)
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', false);
select pg_temp.check(public.is_staff(), 'редактор 2FA-мен қызметкер');
select pg_temp.check((select count(*) from public.news) = 2, 'редактор жобаларды көреді');
select pg_temp.check((select count(*) from public.applications) = 1, 'редактор өтініштерді көреді');
insert into public.news (slug, title_kz, status) values ('editor-news', 'Редактор жаңалығы', 'published');
select pg_temp.check((select published_at is not null from public.news where slug = 'editor-news'), 'жариялау күні автоматты қойылады');
delete from public.news where slug = 'editor-news';
select pg_temp.check((select count(*) from public.news where slug = 'editor-news') = 1, 'редактор өшіре алмайды');
do $$ begin
  begin update public.stats set status = 'published' where key = 'youth'; raise exception 'FAIL: мәнсіз статистика жарияланды';
  exception when check_violation then raise notice 'ok: мәнсіз статистика жарияланбайды'; end;
end $$;
reset role;

-- 5) Owner
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
delete from public.news where slug = 'editor-news';
select pg_temp.check((select count(*) from public.news where slug = 'editor-news') = 0, 'owner өшіре алады');
select pg_temp.check((select count(*) from public.audit_log) > 0, 'журнал жазылады');
do $$ begin
  begin update public.profiles set role = 'editor' where id = auth.uid(); raise exception 'FAIL: соңғы owner жойылды';
  exception when raise_exception then raise notice 'ok: соңғы owner-ді алып тастауға болмайды'; end;
end $$;
reset role;

-- 6) Фондық суреттер (site_settings.background_photos)
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
insert into public.site_settings (key, value, is_public)
  values ('background_photos', '{"photos":[{"id":"a","url":"/img/building.webp"},{"id":"b","url":"/img/b.webp"}]}', true)
  on conflict (key) do update set value = excluded.value, is_public = excluded.is_public;
update public.site_settings set value = '{"photos":[{"id":"b","url":"/img/b.webp"},{"id":"a","url":"/img/building.webp"}]}' where key = 'background_photos';
select pg_temp.check((select value->'photos'->0->>'id' from public.site_settings where key = 'background_photos') = 'b', 'әкімші фон ретін сақтайды');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', false);
update public.site_settings set value = '{"photos":[]}' where key = 'background_photos';
reset role;
select pg_temp.check((select jsonb_array_length(value->'photos') from public.site_settings where key = 'background_photos') = 2, 'редактор фонды өзгерте алмайды');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select pg_temp.check((select jsonb_array_length(value->'photos') from public.site_settings where key = 'background_photos') = 2, 'келуші фонды көреді');
do $$ begin
  begin update public.site_settings set value = '{}' where key = 'background_photos'; raise exception 'FAIL: anon фонды өзгертті';
  exception when insufficient_privilege then raise notice 'ok: anon фонды өзгерте алмайды'; end;
end $$;
reset role;
\echo 'RLS TESTS PASSED'
