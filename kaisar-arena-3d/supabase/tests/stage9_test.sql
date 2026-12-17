-- Этап 9: архив игроков и статистика сезона. Только вымышленные данные.
insert into public.teams (id, name_kk, name_ru, name_en, short) values ('t9-club', 'Т9', 'Т9', 'T9', 'T9');
insert into public.tournaments (id, name_kk, name_ru, name_en, season, kind) values ('t9-cup', 'Т9', 'Т9', 'T9', '2099', 'league');
insert into public.players (team_id, full_name, position, active, ext_id) values ('t9-club', 'Тест Активный', 'MF', true, 'kff:999001');
insert into public.players (team_id, full_name, position, active, ext_id) values ('t9-club', 'Тест Ушедший', 'DF', false, 'kff:999002');
insert into public.players (team_id, full_name, position, active) values ('t9-club', 'Тест Скрытый', 'FW', false);
insert into public.player_season_stats (player_id, tournament_id, games, minutes, goals, source, checked_at)
  select id, 't9-cup', 3, 120, 1, 'тест', '2099-01-01' from public.players where full_name = 'Тест Ушедший';

do $$
begin
  begin
    insert into public.players (team_id, full_name, position, ext_id) values ('t9-club', 'Дубль', 'MF', 'kff:999001');
    raise exception 'ПРОВАЛ: дубль игрока лиги принят';
  exception when unique_violation then null;
  end;
  begin
    insert into public.player_season_stats (player_id, tournament_id, games, source, checked_at)
      select id, 't9-cup', 100, 'тест', '2099-01-01' from public.players where full_name = 'Тест Активный';
    raise exception 'ПРОВАЛ: принято 100 матчей';
  exception when check_violation then null;
  end;
  insert into public.media_templates (kind, name, style, format, data) values ('pstats', 'тест', 'minimal', 'post', '{}'::jsonb);
  delete from public.media_templates where name = 'тест' and kind = 'pstats';
end $$;

set role anon;
do $$
declare n int;
begin
  select count(*) into n from public.players where team_id = 't9-club';
  if n <> 2 then raise exception 'ПРОВАЛ: гость видит % игроков (ждём 2: в заявке и ушедший со статистикой)', n; end if;
  if exists (select 1 from public.players where full_name = 'Тест Скрытый') then raise exception 'ПРОВАЛ: скрытый игрок без статистики виден гостю'; end if;
  select count(*) into n from public.player_season_stats s join public.players p on p.id = s.player_id where p.team_id = 't9-club';
  if n <> 1 then raise exception 'ПРОВАЛ: статистика ушедшего не видна гостю'; end if;
  begin
    insert into public.player_season_stats (player_id, tournament_id, source, checked_at)
      select id, 't9-cup', 'взлом', '2099-01-01' from public.players where full_name = 'Тест Активный';
    raise exception 'ПРОВАЛ: гость записал статистику';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

delete from public.players where team_id = 't9-club';
delete from public.tournaments where id = 't9-cup';
delete from public.teams where id = 't9-club';
do $$ begin raise notice 'ПРОВЕРКИ ЭТАПА 9 ПРОЙДЕНЫ'; end $$;
