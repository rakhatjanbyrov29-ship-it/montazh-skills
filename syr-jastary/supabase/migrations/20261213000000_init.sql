-- =====================================================================
-- Сыр жастары — бастапқы схема
-- Supabase (Postgres 15+). Барлық кестеде RLS қосулы.
-- Рөлдер: owner (иесі), admin, editor. Келушілер (anon) тек
-- жарияланған мазмұнды оқиды және өтініш / тіркелім жібере алады.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Профильдер мен рөлдер
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'none' check (role in ('none', 'editor', 'admin', 'owner')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Жаңа пайдаланушы құрылғанда профиль автоматты түрде ашылады (рөлсіз).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ағымдағы пайдаланушы рөлі
create or replace function public.current_role_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none');
$$;

-- Екі факторлы кіру (aal2) расталған ба
create or replace function public.has_mfa()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

-- Мазмұнды өңдей алатын қызметкер: рөлі бар және 2FA өткен
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role_name() in ('editor', 'admin', 'owner') and public.has_mfa();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role_name() in ('admin', 'owner') and public.has_mfa();
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role_name() = 'owner' and public.has_mfa();
$$;

-- Профиль саясаттары: әркім өзін көреді; owner барлығын басқарады.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: owner manages" on public.profiles
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Пайдаланушы өз рөлін өзгерте алмайды (owner ғана).
create or replace function public.guard_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- auth.uid() бос болса — бұл Supabase SQL Editor (сервер), алғашқы owner-ді тағайындау үшін.
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_owner() then
    raise exception 'only owner can change roles';
  end if;
  if old.role = 'owner' and new.role <> 'owner'
     and (select count(*) from public.profiles where role = 'owner') <= 1 then
    raise exception 'cannot remove the last owner';
  end if;
  return new;
end;
$$;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_role_change();

-- ---------------------------------------------------------------------
-- Жалпы: updated_at
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Сайт баптаулары (байланыс, әлеуметтік желі, AI қосқышы, дизайн, SEO)
-- ---------------------------------------------------------------------
create table public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
create trigger site_settings_touch before update on public.site_settings
  for each row execute function public.touch_updated_at();
create policy "settings: public read" on public.site_settings
  for select using (is_public or public.is_staff());
create policy "settings: admin write" on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Тек расталған дерек: Instagram. Қалғаны бос, админ толтырады.
insert into public.site_settings (key, value) values
  ('contacts', jsonb_build_object(
      'instagram', 'syr_jastary',
      'address_kz', null, 'address_ru', null,
      'phone', null, 'email', null,
      'hours_kz', null, 'hours_ru', null)),
  ('ai', jsonb_build_object('enabled', false)),
  ('seo', jsonb_build_object(
      'title_kz', 'Сыр жастары — Облыстық жастар ресурстық орталығы',
      'title_ru', 'Сыр жастары — Областной молодёжный ресурсный центр',
      'description_kz', 'Жаңа идеялар. Жаңа мүмкіндіктер. Жарқын болашақ.',
      'description_ru', 'Новые идеи. Новые возможности. Светлое будущее.')),
  ('design', jsonb_build_object('hero_image', '/img/building.webp'));

-- ---------------------------------------------------------------------
-- Басшылық және бөлімдер
-- ---------------------------------------------------------------------
create table public.leaders (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  kind text not null check (kind in ('head', 'department')),
  name_kz text not null,
  name_ru text,
  position_kz text not null,
  position_ru text,
  bio_kz text,
  bio_ru text,
  photo_url text,
  sort int not null default 0,
  status text not null default 'published' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Мазмұн кестелері (ортақ құрылым: status draft/published)
-- ---------------------------------------------------------------------
create table public.news (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]+$'),
  title_kz text not null,
  title_ru text,
  excerpt_kz text,
  excerpt_ru text,
  body_kz text,
  body_ru text,
  cover_url text,
  published_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]+$'),
  title_kz text not null,
  title_ru text,
  summary_kz text,
  summary_ru text,
  body_kz text,
  body_ru text,
  cover_url text,
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

create table public.districts (
  id text primary key,
  name_kz text not null,
  name_ru text not null,
  address_kz text,
  address_ru text,
  phone text,
  email text,
  instagram text,
  sort int not null default 0,
  status text not null default 'published' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

insert into public.districts (id, name_kz, name_ru, sort) values
  ('qyzylorda', 'Қызылорда қаласы', 'Город Кызылорда', 1),
  ('aral', 'Арал ауданы', 'Аральский район', 2),
  ('kazaly', 'Қазалы ауданы', 'Казалинский район', 3),
  ('karmakshy', 'Қармақшы ауданы', 'Кармакшинский район', 4),
  ('zhalagash', 'Жалағаш ауданы', 'Жалагашский район', 5),
  ('syrdarya', 'Сырдария ауданы', 'Сырдарьинский район', 6),
  ('shieli', 'Шиелі ауданы', 'Шиелийский район', 7),
  ('zhanakorgan', 'Жаңақорған ауданы', 'Жанакорганский район', 8);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title_kz text not null,
  title_ru text,
  description_kz text,
  description_ru text,
  place_kz text,
  place_ru text,
  district_id text references public.districts (id),
  starts_at timestamptz not null,
  ends_at timestamptz,
  cover_url text,
  registration_open boolean not null default false,
  capacity int check (capacity is null or capacity > 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in
    ('career', 'education', 'grants', 'business', 'volunteer', 'practice', 'courses', 'trainings', 'idea', 'consult')),
  title_kz text not null,
  title_ru text,
  body_kz text,
  body_ru text,
  link_url text check (link_url is null or link_url ~ '^https?://'),
  deadline date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

create table public.prides (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('sport', 'art', 'science', 'education', 'business', 'volunteer', 'culture')),
  name_kz text not null,
  name_ru text,
  achievement_kz text not null,
  achievement_ru text,
  photo_url text,
  district_id text references public.districts (id),
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

create table public.media_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('photo', 'video')),
  title_kz text,
  title_ru text,
  url text not null,
  thumb_url text,
  album text,
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

-- Статистика: белгілері дайын, мәндері бос әрі жарияланбаған.
create table public.stats (
  key text primary key,
  label_kz text not null,
  label_ru text not null,
  value numeric check (value is null or value >= 0),
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now(),
  constraint stats_published_needs_value check (status = 'draft' or value is not null)
);
insert into public.stats (key, label_kz, label_ru, sort) values
  ('youth', 'Қамтылған жастар', 'Охвачено молодёжи', 1),
  ('events', 'Өткізілген іс-шаралар', 'Проведено мероприятий', 2),
  ('projects', 'Жүзеге асырылған жобалар', 'Реализовано проектов', 3),
  ('volunteers', 'Белсенді волонтерлер', 'Активных волонтёров', 4),
  ('supported', 'Қолдау көрсетілген жастар', 'Получили поддержку', 5);

-- Конструктормен жасалатын беттер
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]+$'),
  title_kz text not null,
  title_ru text,
  blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),
  seo_title_kz text,
  seo_title_ru text,
  seo_description_kz text,
  seo_description_ru text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);

-- Мазмұн кестелеріне ортақ RLS және updated_at
do $$
declare t text;
begin
  foreach t in array array['leaders', 'news', 'projects', 'districts', 'events', 'opportunities', 'prides', 'media_items', 'stats', 'pages']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
    execute format('create policy %I on public.%I for select using (status = ''published'' or public.is_staff())', t || ': public read published', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_staff())', t || ': staff insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_staff()) with check (public.is_staff())', t || ': staff update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || ': admin delete', t);
  end loop;
end;
$$;

-- Жаңалық жарияланғанда күні қойылады
create or replace function public.set_published_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$$;
create trigger news_published_at before insert or update on public.news
  for each row execute function public.set_published_at();

-- ---------------------------------------------------------------------
-- Өтініштер (басшыға, кері байланыс, кеңес) — келуші тек жібереді
-- ---------------------------------------------------------------------
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('head', 'feedback', 'consult')),
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text check (phone is null or char_length(phone) <= 32),
  email text check (email is null or char_length(email) <= 160),
  message text not null check (char_length(message) between 5 and 4000),
  district_id text references public.districts (id),
  lang text not null default 'kz' check (lang in ('kz', 'ru')),
  consent boolean not null check (consent),
  status text not null default 'new' check (status in ('new', 'in_progress', 'done', 'spam')),
  note text,
  created_at timestamptz not null default now(),
  constraint applications_contact check (phone is not null or email is not null)
);
alter table public.applications enable row level security;
create policy "applications: anyone submits new" on public.applications
  for insert to anon, authenticated
  with check (status = 'new' and note is null);
create policy "applications: staff read" on public.applications
  for select to authenticated using (public.is_staff());
create policy "applications: staff update" on public.applications
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "applications: admin delete" on public.applications
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Іс-шараға тіркелу — тек тіркелу ашық, жарияланған іс-шараға
-- ---------------------------------------------------------------------
create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (char_length(phone) between 5 and 32),
  email text check (email is null or char_length(email) <= 160),
  age int check (age is null or age between 10 and 100),
  district_id text references public.districts (id),
  consent boolean not null check (consent),
  status text not null default 'new' check (status in ('new', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);
alter table public.event_registrations enable row level security;

create or replace function public.event_accepts_registration(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event
      and e.status = 'published'
      and e.registration_open
      and coalesce(e.ends_at, e.starts_at) > now()
      and (e.capacity is null or
           (select count(*) from public.event_registrations r
             where r.event_id = e.id and r.status <> 'cancelled') < e.capacity)
  );
$$;

create policy "registrations: anyone registers to open event" on public.event_registrations
  for insert to anon, authenticated
  with check (status = 'new' and public.event_accepts_registration(event_id));
create policy "registrations: staff read" on public.event_registrations
  for select to authenticated using (public.is_staff());
create policy "registrations: staff update" on public.event_registrations
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "registrations: admin delete" on public.event_registrations
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Әрекеттер журналы
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid default auth.uid(),
  action text not null,
  table_name text not null,
  row_id text,
  at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy "audit: admin read" on public.audit_log
  for select to authenticated using (public.is_admin());

create or replace function public.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid text;
begin
  if tg_op = 'DELETE' then
    rid := to_jsonb(old) ->> (case when tg_table_name in ('stats', 'site_settings') then 'key' else 'id' end);
  else
    rid := to_jsonb(new) ->> (case when tg_table_name in ('stats', 'site_settings') then 'key' else 'id' end);
  end if;
  insert into public.audit_log (action, table_name, row_id) values (lower(tg_op), tg_table_name, rid);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['leaders', 'news', 'projects', 'districts', 'events', 'opportunities', 'prides', 'media_items', 'stats', 'pages', 'site_settings', 'profiles']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit()', t || '_audit', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Басшылықтың бастапқы деректері (тапсырыс беруші берген мәтін)
-- ---------------------------------------------------------------------
insert into public.leaders (slug, kind, name_kz, name_ru, position_kz, position_ru, bio_kz, photo_url, sort) values
  ('ruslan-kurmanov', 'head', 'Руслан Құрманов', 'Руслан Құрманов',
   'Облыстық жастар ресурстық орталығының басшысы.',
   'Руководитель областного молодёжного ресурсного центра.',
   'Орталықтың стратегиялық даму бағыттарын айқындап, өңірдегі мемлекеттік жастар саясатын жүзеге асыруға бағытталған жұмыстарды үйлестіреді. Жастардың әлеуетін дамытуға, бастамаларын қолдауға және жаңа мүмкіндіктер қалыптастыруға бағытталған орталық қызметіне басшылық етеді. Жастармен жұмыс сапасын арттыру және әлеуметтік маңызы бар жобаларды жүзеге асыру бойынша орталықтың жұмысын ұйымдастырады.',
   '/img/ruslan-kurmanov.webp', 0),
  ('togzhan-amanullaeva', 'department', 'Амануллаева Тоғжан', 'Амануллаева Тоғжан',
   'Жастар бастамалары және ұйымдастырылмаған жастармен жұмыс бөлімі',
   'Отдел молодёжных инициатив и работы с неорганизованной молодёжью',
   'Жастардың қоғамдық белсенділігін арттыруға, шығармашылық бастамалары мен идеяларын қолдауға бағытталған жұмыстарды жүзеге асырады. Ұйымдастырылмаған жастарды қоғамдық ортаға бейімдеп, білім алуына, жұмысқа орналасуына және өзін-өзі дамытуына ықпал етеді. Жастардың бос уақытын тиімді ұйымдастырып, әлеуметтік және қоғамдық жобаларға қатысуына мүмкіндік жасайды.',
   '/img/togzhan-amanullaeva.webp', 1),
  ('ali-kenesuly', 'department', 'Әли Кеңесұлы', 'Әли Кеңесұлы',
   'Мониторинг және талдау бөлімі',
   'Отдел мониторинга и анализа',
   'Өңірдегі жастардың әлеуметтік жағдайын, қажеттіліктері мен өзекті мәселелерін зерттейді. Мемлекеттік жастар саясатының жүзеге асырылуына мониторинг жүргізіп, статистикалық деректерді жинақтайды және талдайды. Зерттеу нәтижелері негізінде жастармен жұмыс сапасын арттыруға бағытталған ұсыныстар әзірлейді.',
   '/img/ali-kenesuly.webp', 2),
  ('alikhan-nalibaev', 'department', 'Алихан Нәлібаев', 'Алихан Нәлібаев',
   'Жаңа жобалармен жұмыс және әдістемелік қолдау бөлімі',
   'Отдел работы с новыми проектами и методической поддержки',
   'Жастардың әлеуетін дамытуға бағытталған жаңа, инновациялық және әлеуметтік жобаларды әзірлейді. Жастар ресурстық орталықтарына әдістемелік қолдау көрсетіп, озық тәжірибелерді енгізуге ықпал етеді. Заманауи жұмыс тәсілдерін қалыптастырып, жастарға арналған жобалардың тиімділігін арттыруға бағытталған жұмыстарды ұйымдастырады.',
   '/img/alikhan-nalibaev.webp', 3);

-- Орысша аударма (ресми жариялар алдында тексеріледі)
update public.leaders set bio_ru = 'Определяет стратегические направления развития центра и координирует работу по реализации государственной молодёжной политики в регионе. Руководит деятельностью центра, направленной на развитие потенциала молодёжи, поддержку её инициатив и формирование новых возможностей. Организует работу центра по повышению качества работы с молодёжью и реализации социально значимых проектов.' where slug = 'ruslan-kurmanov';
update public.leaders set bio_ru = 'Ведёт работу по повышению общественной активности молодёжи, поддержке её творческих инициатив и идей. Помогает неорганизованной молодёжи адаптироваться в обществе, получить образование, трудоустроиться и развиваться. Организует полезный досуг молодёжи и создаёт возможности для участия в социальных и общественных проектах.' where slug = 'togzhan-amanullaeva';
update public.leaders set bio_ru = 'Изучает социальное положение, потребности и актуальные проблемы молодёжи региона. Ведёт мониторинг реализации государственной молодёжной политики, собирает и анализирует статистические данные. На основе результатов исследований разрабатывает предложения по повышению качества работы с молодёжью.' where slug = 'ali-kenesuly';
update public.leaders set bio_ru = 'Разрабатывает новые, инновационные и социальные проекты, направленные на развитие потенциала молодёжи. Оказывает методическую поддержку молодёжным ресурсным центрам и способствует внедрению передового опыта. Формирует современные подходы к работе и организует работу по повышению эффективности проектов для молодёжи.' where slug = 'alikhan-nalibaev';

-- ---------------------------------------------------------------------
-- Storage: жария медиа бакеті
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4'])
on conflict (id) do nothing;

create policy "media: public read" on storage.objects
  for select using (bucket_id = 'public-media');
create policy "media: staff upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'public-media' and public.is_staff());
create policy "media: staff update" on storage.objects
  for update to authenticated using (bucket_id = 'public-media' and public.is_staff());
create policy "media: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'public-media' and public.is_admin());
