-- KAISAR ARENA 3D — начальные данные.
-- Секторы и места — ДЕМОНСТРАЦИОННАЯ схема (та же, что в src/data/stadium.config.ts).
-- Матчи помечены is_demo = true: это ТЕСТОВЫЕ матчи, не официальное расписание.

insert into public.sectors (id, stand, idx, zone, rows_count, seats_per_row, press_rows)
select s || i, s, i, z, r, n, case when s = 'B' and i = 3 then '{18,19,20}'::int[] else '{}' end
from (values ('A', 'general', 20, 38), ('B', 'main', 20, 38), ('C', 'home-fans', 17, 20), ('D', 'away-fans', 17, 20))
  as t (s, z, r, n),
  generate_series(1, 5) as i;

-- 11 000 мест. ID совпадают с 3D-моделью: 'A3-R05-S12'.
insert into public.seats (id, sector_id, row_no, seat_no, is_press)
select sc.id || '-R' || lpad(r::text, 2, '0') || '-S' || lpad(k::text, 2, '0'), sc.id, r, k, r = any (sc.press_rows)
from public.sectors sc,
  generate_series(1, sc.rows_count) as r,
  generate_series(1, sc.seats_per_row) as k;

insert into public.zone_prices (zone, base_price) values
  ('general', 3000), ('main', 5000), ('home-fans', 2000), ('away-fans', 2500);

insert into public.teams (id, name_kk, name_ru, name_en, short, color, ink, is_home_club) values
  ('kaisar', 'Қайсар', 'Кайсар', 'Kaisar', 'KAI', '#d71920', '#ffffff', true),
  ('ordabasy', 'Ордабасы', 'Ордабасы', 'Ordabasy', 'ORD', '#2563c9', '#ffffff', false),
  ('tobol', 'Тобыл', 'Тобол', 'Tobol', 'TOB', '#1f8a46', '#ffffff', false),
  ('kairat', 'Қайрат', 'Кайрат', 'Kairat', 'KRT', '#f2c21b', '#17130a', false),
  ('aktobe', 'Ақтөбе', 'Актобе', 'Aktobe', 'AKT', '#8f1d2c', '#ffffff', false),
  ('astana', 'Астана', 'Астана', 'Astana', 'AST', '#27a4dd', '#ffffff', false);

-- Время — местное время Кызылорды (UTC+5).
insert into public.matches (id, home_team_id, away_team_id, kickoff, competition, round, price_factor, big, is_demo) values
  ('m1', 'kaisar', 'ordabasy', '2027-03-07 17:00+05', 'league', '1', 1.2, false, true),
  ('m2', 'kaisar', 'tobol', '2027-03-21 18:00+05', 'league', '3', 1.0, false, true),
  ('m3', 'kaisar', 'kairat', '2027-04-04 19:00+05', 'league', '5', 1.5, true, true),
  ('m4', 'kaisar', 'aktobe', '2027-04-15 18:30+05', 'cup', 'qf', 1.1, false, true),
  ('m5', 'kaisar', 'astana', '2027-04-25 19:00+05', 'league', '8', 1.4, true, true);

-- Ложа прессы не продаётся: hold_seats отклоняет места is_press, сайт показывает их занятыми.
