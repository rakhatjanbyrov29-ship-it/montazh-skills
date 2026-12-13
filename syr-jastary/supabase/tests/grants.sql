-- Supabase storage схемасының әдепкі гранттары (жобада бар, тест үшін қайталанады).
-- public схемасының гранттары миграцияда: 20261213010000_grants.sql
grant select, insert, update, delete on storage.objects to anon, authenticated;
