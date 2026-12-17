-- Этап 9, часть 2: архив игроков, покинувших клуб.
-- Скрытый игрок (active = false), у которого есть статистика сезона, виден на сайте в архиве клуба.
-- Скрытый игрок без статистики по-прежнему виден только администратору и редактору.
-- Статистика сезона открыта для чтения всем (в ней нет имён, только числа).
drop policy if exists pss_read on public.player_season_stats;
create policy pss_read on public.player_season_stats for select to anon, authenticated using (true);

drop policy if exists players_read on public.players;
create policy players_read on public.players for select to anon, authenticated
  using (active or (select public.is_editor()) or exists (select 1 from public.player_season_stats s where s.player_id = players.id));

-- Медиа-центр: новый тип постера «Статистика игрока за сезон» (pstats) — его шаблоны тоже можно сохранять.
alter table public.media_templates drop constraint if exists media_templates_kind_check;
alter table public.media_templates add constraint media_templates_kind_check
  check (kind in ('matchday', 'lineup', 'halftime', 'fulltime', 'goal', 'poll', 'motm', 'table', 'calendar', 'birthday', 'pstats'));
