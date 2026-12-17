-- Этап 9: база игроков КПЛ. Только добавляет новые поля и таблицу, существующие данные не меняет.
alter table public.players
  add column if not exists ext_id text check (ext_id ~ '^kff:[0-9]{1,9}$'),
  add column if not exists height_cm int check (height_cm between 140 and 220),
  add column if not exists weight_kg int check (weight_kg between 40 and 130),
  add column if not exists nat_note text check (char_length(nat_note) <= 120),
  add column if not exists source_url text check (char_length(source_url) <= 300 and source_url ~ '^https://[^[:space:]"''<>]+$'),
  add column if not exists checked_at date;
create unique index if not exists players_team_ext_uq on public.players (team_id, ext_id) where ext_id is not null;

create table if not exists public.player_season_stats (
  player_id uuid not null references public.players (id) on delete cascade,
  tournament_id text not null references public.tournaments (id) on delete cascade,
  games int not null default 0 check (games between 0 and 99),
  starts int not null default 0 check (starts between 0 and 99),
  minutes int not null default 0 check (minutes between 0 and 9999),
  goals int not null default 0 check (goals between 0 and 99),
  assists int not null default 0 check (assists between 0 and 99),
  yellow int not null default 0 check (yellow between 0 and 99),
  red int not null default 0 check (red between 0 and 99),
  source text not null check (char_length(source) between 1 and 80),
  checked_at date not null,
  updated_at timestamptz not null default now(),
  primary key (player_id, tournament_id)
);
create index if not exists player_season_stats_t_idx on public.player_season_stats (tournament_id);
alter table public.player_season_stats enable row level security;
drop policy if exists pss_read on public.player_season_stats;
create policy pss_read on public.player_season_stats for select to anon, authenticated
  using (exists (select 1 from public.players p where p.id = player_id and (p.active or (select public.is_editor()))));
drop policy if exists pss_editor on public.player_season_stats;
create policy pss_editor on public.player_season_stats for all to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
grant select on public.player_season_stats to anon, authenticated;
grant insert, update, delete on public.player_season_stats to authenticated;
