-- Жаңалықтар агрегаторының RLS және ingest_news тесттері (rls_test.sql-дан кейін іске қосылады).
\set ON_ERROR_STOP on
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as
$$ begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'ok: %', msg; end $$;

-- Тест кілті: 'test-ingest-token-0123456789abcdef0123456789' (тек осы тестте)
insert into public.news_ingest_keys (token_hash) values (encode(sha256(convert_to('test-ingest-token-0123456789abcdef0123456789', 'UTF8')), 'hex'));
update public.news_sources set enabled = true, images_allowed = false where id = 'zhasalash';
update public.news_sources set images_allowed = true where id = 'egemen';

set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select pg_temp.check((select count(*) from public.news_sources) >= 17, 'anon дереккөздер тізімін көреді');
do $$ begin
  begin insert into public.news_external (source_id, url, title, published_at, lang, title_key) values ('zhasalash', 'https://x.kz/1', 'Тест жаңалық', now(), 'kz', 'k');
    raise exception 'FAIL: anon жаңалықты тікелей қосты';
  exception when insufficient_privilege then raise notice 'ok: anon тікелей қоса алмайды'; end;
  begin perform public.ingest_news('wrong-token-wrong-token-wrong-token-xx', 'zhasalash', 'ok', null, '[]');
    raise exception 'FAIL: қате кілт қабылданды';
  exception when insufficient_privilege then raise notice 'ok: қате кілт қабылданбайды'; end;
  begin perform count(*) from public.news_ingest_keys; raise exception 'FAIL: anon кілт хэшін оқыды';
  exception when insufficient_privilege then raise notice 'ok: anon кілт хэшін оқи алмайды'; end;
  begin update public.news_sources set enabled = false where id = 'zhasalash'; raise exception 'FAIL: anon дереккөзді өзгертті';
  exception when insufficient_privilege then raise notice 'ok: anon дереккөзді өзгерте алмайды'; end;
end $$;

select pg_temp.check(public.ingest_news('test-ingest-token-0123456789abcdef0123456789', 'zhasalash', 'ok', null, jsonb_build_array(
  jsonb_build_object('url', 'https://zhasalash.kz/news/a', 'title', 'Жастарға арналған грант басталды', 'excerpt', 'Қысқаша', 'image_url', 'https://zhasalash.kz/a.jpg',
                     'published_at', now() - interval '1 hour', 'category', 'grants', 'title_key', 'жастарға арналған грант басталды'),
  jsonb_build_object('url', 'https://zhasalash.kz/news/a', 'title', 'Сол сілтеме қайта', 'published_at', now(), 'title_key', 'сол сілтеме қайта'),
  jsonb_build_object('url', 'https://zhasalash.kz/news/old', 'title', 'Өте ескі жаңалық', 'published_at', now() - interval '400 days', 'title_key', 'өте ескі жаңалық'),
  jsonb_build_object('url', 'javascript:alert(1)', 'title', 'Зиянды сілтеме', 'published_at', now(), 'title_key', 'зиянды сілтеме')
)) = 1, 'дұрыс кілтпен 1 жаңалық қосылды (қайталанған, ескі және зиянды сілтеме өткізілді)');
select pg_temp.check((select image_url from public.news_external where url = 'https://zhasalash.kz/news/a') is null, 'суретке рұқсат жоқ дереккөздің суреті сақталмайды');
select pg_temp.check(public.ingest_news('test-ingest-token-0123456789abcdef0123456789', 'egemen', 'ok', null, jsonb_build_array(
  jsonb_build_object('url', 'https://egemen.kz/x', 'title', 'Жастарға арналған грант басталды!', 'published_at', now(), 'title_key', 'жастарға арналған грант басталды'),
  jsonb_build_object('url', 'https://egemen.kz/y', 'title', 'Студенттер форумы өтті', 'image_url', 'https://egemen.kz/y.jpg', 'published_at', now(), 'title_key', 'студенттер форумы өтті'),
  jsonb_build_object('url', 'https://egemen.kz/z', 'title', 'Ауа райы туралы хабар', 'published_at', now(), 'title_key', 'ауа райы туралы хабар', 'filtered', true)
)) = 1, 'басқа дереккөздегі бірдей тақырып қайталанбайды, сүзгіден өтпегені саналмайды');
select pg_temp.check((select count(*) from public.ingest_known_urls('test-ingest-token-0123456789abcdef0123456789', 'egemen')) = 2, 'сүзгіден өтпеген сілтеме де белгілі болып сақталады');
select pg_temp.check((select image_url from public.news_external where url = 'https://egemen.kz/y') = 'https://egemen.kz/y.jpg', 'рұқсат бар дереккөздің суреті сақталады');
select pg_temp.check((select count(*) from public.ingest_known_urls('test-ingest-token-0123456789abcdef0123456789', 'zhasalash')) = 1, 'белгілі сілтемелер қайтарылады');
select pg_temp.check((select count(*) from public.news_external) = 2, 'anon жиналған жаңалықтарды көреді, сүзгіден өтпегенін көрмейді');
reset role;
select pg_temp.check((select last_status from public.news_sources where id = 'zhasalash') = 'ok' and (select last_added from public.news_sources where id = 'zhasalash') = 1, 'дереккөз күйі жазылды');

-- Редактор жаңалықты жасырады, дереккөзді өзгерте алмайды
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', false);
update public.news_external set status = 'hidden' where url = 'https://egemen.kz/y';
update public.news_sources set enabled = false where id = 'egemen';
reset role;
select pg_temp.check((select status from public.news_external where url = 'https://egemen.kz/y') = 'hidden', 'редактор жаңалықты жасыра алады');
select pg_temp.check((select enabled from public.news_sources where id = 'egemen'), 'редактор дереккөзді өшіре алмайды');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select pg_temp.check((select count(*) from public.news_external) = 1, 'жасырылған жаңалық сайтта көрінбейді');
reset role;

-- Owner дереккөзді өшіреді — оның жаңалықтары жасырылады
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
update public.news_sources set enabled = false where id = 'zhasalash';
select pg_temp.check((select count(*) from public.news_ingest_keys) = 1, 'owner кілт күйін көреді');
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select pg_temp.check((select count(*) from public.news_external) = 0, 'өшірілген дереккөздің жаңалықтары көрінбейді');
select pg_temp.check(public.ingest_news('test-ingest-token-0123456789abcdef0123456789', 'zhasalash', 'ok', null, jsonb_build_array(
  jsonb_build_object('url', 'https://zhasalash.kz/news/b', 'title', 'Жаңа жастар жобасы', 'published_at', now(), 'title_key', 'жаңа жастар жобасы'))) = 0,
  'өшірілген дереккөзге жаңалық қосылмайды');
reset role;
\echo 'AGGREGATOR TESTS PASSED'
