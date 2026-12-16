-- KAISAR ARENA · этап 8 — KAISAR MEDIA CENTER: пользовательские шаблоны постеров и библиотека логотипов спонсоров.
-- Выполнять после восьмого файла (этап 7). Повторный запуск безопасен. Платные сервисы не подключаются.
-- Доступ — только администратору и спортивному редактору (is_editor). Болельщики и гости эти таблицы не видят.

-- Сохранённые шаблоны: стиль, формат, цвета, фон, сдвиги и правки элементов (картинки — сжатые, внутри data).
create table if not exists public.media_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  kind text not null check (kind in ('matchday', 'lineup', 'halftime', 'fulltime', 'goal', 'poll', 'motm', 'table', 'calendar', 'birthday')),
  style text not null check (style in ('minimal', 'dynamic', 'cinematic')),
  format text not null check (format in ('post', 'story', 'square', 'led')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 3000000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists media_templates_kind_idx on public.media_templates (kind, updated_at desc);

-- Библиотека картинок: логотипы спонсоров и фоны (сжатые data-URL, до ~1 МБ каждая).
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('sponsor', 'background')),
  name text not null default '' check (char_length(name) <= 80),
  data_url text not null check (data_url ~ '^data:image/(png|jpeg|webp);base64,' and octet_length(data_url) < 1500000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists media_assets_kind_idx on public.media_assets (kind, created_at desc);

drop trigger if exists media_templates_touch on public.media_templates;
create trigger media_templates_touch before update on public.media_templates for each row execute function public.touch_updated_at();

alter table public.media_templates enable row level security;
alter table public.media_assets enable row level security;
drop policy if exists media_templates_editor on public.media_templates;
drop policy if exists media_assets_editor on public.media_assets;
create policy media_templates_editor on public.media_templates for all to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
create policy media_assets_editor on public.media_assets for all to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));

revoke all on public.media_templates, public.media_assets from anon, authenticated;
grant select, insert, update, delete on public.media_templates, public.media_assets to authenticated;
