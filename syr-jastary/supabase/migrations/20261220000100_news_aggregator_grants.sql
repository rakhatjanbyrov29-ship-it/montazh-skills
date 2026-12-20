-- =====================================================================
-- Жаңалық агрегаторы — рұқсаттар (GRANT). Қайта іске қосуға болады.
--
-- Маңызды: 20261213010000_grants.sql барлық кестенің рұқсатын алып тастап,
-- тек өз тізіміндегілерге қайта береді. Сол файлды қайта іске қоссаңыз,
-- кейін ОСЫ файлды да қайта іске қосыңыз, әйтпесе агрегатор тоқтайды.
-- =====================================================================
begin;

grant select on public.news_sources, public.news_external to anon, authenticated;
grant insert, update, delete on public.news_sources to authenticated;
grant update, delete on public.news_external to authenticated;
grant select, insert, update on public.news_ingest_keys to authenticated;

revoke execute on function public.news_ingest_ok(text) from public, anon, authenticated;
revoke execute on function public.ingest_news(text, text, text, text, jsonb) from public;
revoke execute on function public.ingest_known_urls(text, text) from public;
grant execute on function public.ingest_news(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.ingest_known_urls(text, text) to anon, authenticated;

commit;
