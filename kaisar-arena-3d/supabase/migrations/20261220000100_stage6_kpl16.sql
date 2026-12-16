-- KAISAR ARENA · этап 6, дополнение: 16 участников КПЛ-2026, исключение «Тараза» без удаления данных.
-- Повторный запуск безопасен. Результаты матчей не добавляются.

alter table public.tournament_teams add column if not exists excluded boolean not null default false;

insert into public.teams (id, name_kk, name_ru, name_en, short, color, ink, is_home_club) values
  ('okzhetpes', 'Оқжетпес', 'Окжетпес', 'Okzhetpes', 'OKZ', '#303080', '#ffffff', false),
  ('ulytau', 'Ұлытау', 'Улытау', 'Ulytau', 'ULY', '#181848', '#ffffff', false),
  ('kyzylzhar', 'Қызылжар', 'Кызылжар', 'Kyzylzhar', 'KZH', '#c80018', '#ffffff', false),
  ('ertis', 'Ертіс', 'Иртыш', 'Ertis', 'ERT', '#183090', '#ffffff', false),
  ('altai', 'Алтай', 'Алтай', 'Altai', 'ALT', '#001848', '#ffffff', false),
  ('zhetisu', 'Жетісу', 'Жетысу', 'Zhetisu', 'ZHT', '#003048', '#ffffff', false)
on conflict (id) do nothing;

update public.teams set color = '#006030', ink = '#ffffff' where id = 'elimai' and color = '#3a3d44';
update public.teams set color = '#f0d830', ink = '#111111' where id = 'zhenis' and color = '#3a3d44';
update public.teams set color = '#006030', ink = '#ffffff' where id = 'atyrau' and color = '#3a3d44';
update public.teams set color = '#1a1a1a', ink = '#30a8d8' where id = 'kaspiy' and color = '#3a3d44';

insert into public.tournament_teams (tournament_id, team_id, excluded)
select 'kpl-2026', t.id, false from public.teams t
where t.id in ('ordabasy', 'kairat', 'astana', 'okzhetpes', 'aktobe', 'elimai', 'tobol', 'zhenis',
               'ulytau', 'kyzylzhar', 'kaspiy', 'ertis', 'atyrau', 'altai', 'zhetisu', 'kaisar')
  and exists (select 1 from public.tournaments where id = 'kpl-2026')
on conflict (tournament_id, team_id) do update set excluded = false;

update public.tournament_teams set excluded = true where tournament_id = 'kpl-2026' and team_id = 'taraz';

create or replace function public.sports_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'tournaments', coalesce((select jsonb_agg(to_jsonb(t) order by t.is_main desc, t.sort, t.id) from public.tournaments t), '[]'),
    'tteams', coalesce((select jsonb_agg(jsonb_build_array(x.tournament_id, x.team_id)) from public.tournament_teams x where not x.excluded), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name_kk', t.name_kk, 'name_ru', t.name_ru, 'name_en', t.name_en,
        'short', t.short, 'color', t.color, 'ink', t.ink, 'home', t.is_home_club, 'logo', t.logo_url)) from public.teams t), '[]'),
    'fixtures', coalesce((select jsonb_agg(to_jsonb(f) - 'source' - 'external_id' order by f.kickoff)
        from (select * from public.fixtures order by kickoff desc limit 600) f), '[]'),
    'adjust', coalesce((select jsonb_agg(jsonb_build_object('t', a.tournament_id, 'team', a.team_id, 'points', a.points, 'reason', a.reason))
        from public.standing_adjustments a), '[]'),
    'rev', (select coalesce(max(extract(epoch from f.updated_at)), 0) from public.fixtures f)
  );
$$;
grant execute on function public.sports_snapshot() to anon, authenticated;
