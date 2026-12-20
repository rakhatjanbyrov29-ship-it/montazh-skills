-- =====================================================================
-- Сыр жастары — жастар жаңалықтарының агрегаторы
--
-- Supabase → SQL Editor-да бір рет іске қосыңыз (бұрынғы кестелерге тимейді).
-- Не қосылады:
--   news_sources      — дереккөздер (админ-панельден басқарылады)
--   news_external     — дереккөздерден жиналған жаңалықтар (тақырып, қысқаша, күні, сілтеме)
--   news_ingest_keys  — жинаушы функцияның кілтінің ХЭШІ (кілттің өзі базада сақталмайды)
--   ingest_news(...)  — жинаушы тек осы функция арқылы жазады; кілт дұрыс болмаса — бас тартады
-- Бар «Жаңалықтар» (news) кестесі өзгермейді.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- Дереккөздер
-- ---------------------------------------------------------------------
create table public.news_sources (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 2 and 80),
  site_url text not null check (site_url ~ '^https://'),
  -- rss: RSS/Atom лентасы; sitemap: сайт картасы + бет метадеректері; html: жаңалықтар тізімі беті + бет метадеректері
  kind text not null check (kind in ('rss', 'sitemap', 'html')),
  feed_url text check (feed_url is null or feed_url ~ '^https://'),
  lang text not null default 'kz' check (lang in ('kz', 'ru')),
  -- Әдепкі өңір: 'kz' — бүкіл Қазақстан, 'qyzylorda' — Қызылорда облысы
  region text not null default 'kz' check (region in ('kz', 'qyzylorda')),
  -- Дереккөздің бәрі жастар тақырыбында ма (онда сүзгі қолданылмайды)
  youth_only boolean not null default false,
  -- Суретті көрсетуге рұқсат (редакциямен келісілгенде ғана қосыңыз)
  images_allowed boolean not null default false,
  enabled boolean not null default true,
  sort int not null default 0,
  note text,
  last_run_at timestamptz,
  last_ok_at timestamptz,
  last_status text check (last_status is null or last_status in ('ok', 'empty', 'error')),
  last_error text,
  last_added int,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Жиналған жаңалықтар
-- ---------------------------------------------------------------------
create table public.news_external (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.news_sources (id) on delete cascade,
  url text not null unique check (url ~ '^https?://' and length(url) <= 600),
  title text not null check (length(title) between 5 and 400),
  excerpt text check (excerpt is null or length(excerpt) <= 600),
  image_url text check (image_url is null or (image_url ~ '^https://' and length(image_url) <= 600)),
  published_at timestamptz not null,
  lang text not null check (lang in ('kz', 'ru')),
  region text not null default 'kz' check (region in ('kz', 'qyzylorda')),
  category text not null default 'other'
    check (category in ('education', 'grants', 'volunteer', 'career', 'sport', 'culture', 'policy', 'other')),
  -- Қайталануды табу үшін қалыпқа келтірілген тақырып
  title_key text not null,
  -- filtered: жастар сүзгісінен өтпеген (жұртқа көрінбейді; әкімші қолмен жариялай алады).
  -- Сайт беттерін қайта-қайта ашпау үшін сақталады.
  status text not null default 'published' check (status in ('published', 'hidden', 'filtered')),
  fetched_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_external_published_idx on public.news_external (published_at desc);
create index news_external_title_key_idx on public.news_external (title_key, published_at);
create index news_external_source_idx on public.news_external (source_id, published_at desc);

-- ---------------------------------------------------------------------
-- Жинаушы кілтінің хэші (бір жол)
-- ---------------------------------------------------------------------
create table public.news_ingest_keys (
  id int primary key default 1 check (id = 1),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.news_sources enable row level security;
alter table public.news_external enable row level security;
alter table public.news_ingest_keys enable row level security;

-- Дереккөздер тізімі жария (атауы мен сілтемесі сайтта көрсетіледі), өзгертеді тек әкімші
create policy "news_sources: read" on public.news_sources for select using (true);
create policy "news_sources: admin insert" on public.news_sources for insert to authenticated with check (public.is_admin());
create policy "news_sources: admin update" on public.news_sources for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "news_sources: admin delete" on public.news_sources for delete to authenticated using (public.is_admin());

-- Жаңалықтар: келуші тек жарияланғанын және қосулы дереккөздікін көреді
create policy "news_external: public read" on public.news_external for select using (
  (status = 'published' and exists (select 1 from public.news_sources s where s.id = source_id and s.enabled))
  or public.is_staff()
);
-- Тікелей қосуға болмайды (тек ingest_news арқылы); қызметкер жасыра/көрсете алады, әкімші өшіреді
create policy "news_external: staff update" on public.news_external for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "news_external: admin delete" on public.news_external for delete to authenticated using (public.is_admin());

-- Кілт хэшін тек әкімші жазады және көреді
create policy "news_ingest_keys: admin read" on public.news_ingest_keys for select to authenticated using (public.is_admin());
create policy "news_ingest_keys: admin insert" on public.news_ingest_keys for insert to authenticated with check (public.is_admin());
create policy "news_ingest_keys: admin update" on public.news_ingest_keys for update to authenticated using (public.is_admin()) with check (public.is_admin());

create trigger news_sources_touch before update on public.news_sources for each row execute function public.touch_updated_at();
create trigger news_external_touch before update on public.news_external for each row execute function public.touch_updated_at();
create trigger news_sources_audit after insert or update or delete on public.news_sources for each row execute function public.write_audit();
create trigger news_ingest_keys_audit after insert or update or delete on public.news_ingest_keys for each row execute function public.write_audit();

-- ---------------------------------------------------------------------
-- Жинаушы функциялары (кілтпен қорғалған)
-- ---------------------------------------------------------------------
create or replace function public.news_ingest_ok(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_token is not null and length(p_token) >= 32 and exists (
    select 1 from public.news_ingest_keys k
    where k.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  );
$$;

-- Дереккөздің соңғы сілтемелері (қайта жүктемеу үшін, жасырылғандары да)
create or replace function public.ingest_known_urls(p_token text, p_source text)
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.news_ingest_ok(p_token) then
    raise exception 'invalid ingest token' using errcode = '42501';
  end if;
  return query
    select e.url from public.news_external e
    where e.source_id = p_source
    order by e.published_at desc
    limit 500;
end;
$$;

-- Жаңалықтарды қосу. Қайталанатын сілтеме мен 3 күн ішіндегі бірдей тақырып өткізіліп жіберіледі.
-- Нәтиже — жаңадан қосылған жаңалық саны.
create or replace function public.ingest_news(p_token text, p_source text, p_status text, p_error text, p_items jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  src public.news_sources;
  it jsonb;
  added int := 0;
  n int;
  v_pub timestamptz;
  v_key text;
begin
  if not public.news_ingest_ok(p_token) then
    raise exception 'invalid ingest token' using errcode = '42501';
  end if;
  select * into src from public.news_sources where id = p_source;
  if not found then
    raise exception 'unknown source %', p_source;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    p_items := '[]'::jsonb;
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'too many items';
  end if;

  if src.enabled then
    for it in select * from jsonb_array_elements(p_items) loop
      v_key := left(coalesce(it ->> 'title_key', ''), 200);
      begin
        v_pub := (it ->> 'published_at')::timestamptz;
      exception when others then
        v_pub := null;
      end;
      -- Келешек күні немесе тым ескі жаңалық қабылданбайды
      if v_pub is null or v_pub > now() + interval '1 day' or v_pub < now() - interval '120 days' or v_key = '' then
        continue;
      end if;
      if exists (
        select 1 from public.news_external e
        where e.title_key = v_key and e.status <> 'filtered' and e.published_at between v_pub - interval '3 days' and v_pub + interval '3 days'
      ) then
        continue;
      end if;
      begin
        insert into public.news_external (source_id, url, title, excerpt, image_url, published_at, lang, region, category, title_key, status)
        values (
          src.id,
          it ->> 'url',
          left(it ->> 'title', 400),
          nullif(left(it ->> 'excerpt', 600), ''),
          case when src.images_allowed then nullif(it ->> 'image_url', '') end,
          v_pub,
          coalesce(nullif(it ->> 'lang', ''), src.lang),
          coalesce(nullif(it ->> 'region', ''), src.region),
          coalesce(nullif(it ->> 'category', ''), 'other'),
          v_key,
          case when (it ->> 'filtered') = 'true' then 'filtered' else 'published' end
        )
        on conflict (url) do nothing;
        get diagnostics n = row_count;
        if (it ->> 'filtered') is distinct from 'true' then
          added := added + n;
        end if;
      exception when check_violation or not_null_violation or invalid_text_representation then
        -- Бір жаман жазба бүкіл жүктемені тоқтатпайды
        null;
      end;
    end loop;
  end if;

  update public.news_sources set
    last_run_at = now(),
    last_ok_at = case when p_status in ('ok', 'empty') then now() else last_ok_at end,
    last_status = case when p_status in ('ok', 'empty', 'error') then p_status else 'error' end,
    last_error = left(p_error, 500),
    last_added = added
  where id = src.id;

  -- Базаны тегін шектен шығармау үшін 120 күннен ескі жаңалықтар өшіріледі
  delete from public.news_external where source_id = src.id and published_at < now() - interval '120 days';
  return added;
end;
$$;

-- ---------------------------------------------------------------------
-- Рұқсаттар
-- ---------------------------------------------------------------------
-- Рұқсаттар бөлек файлда: 20261220000100_news_aggregator_grants.sql (қайта іске қосуға болады).

-- ---------------------------------------------------------------------
-- Бастапқы дереккөздер (тексерілді 2026-12-20). Әкімші кез келгенін өшіре/өзгерте алады.
-- ---------------------------------------------------------------------
insert into public.news_sources (id, name, site_url, kind, feed_url, lang, region, youth_only, enabled, sort, note) values
  ('zhasalash', 'Jas Alash', 'https://zhasalash.kz', 'rss', 'https://zhasalash.kz/rss/', 'kz', 'kz', false, true, 10, 'RSS'),
  ('eljastary', '«Жастар» ғылыми-зерттеу орталығы', 'https://eljastary.kz', 'rss', 'https://eljastary.kz/?feed=rss2', 'kz', 'kz', true, true, 20, 'RSS'),
  ('cisc', 'Азаматтық бастамаларды қолдау орталығы', 'https://cisc.kz', 'rss', 'https://cisc.kz/feed/', 'kz', 'kz', false, true, 30, 'RSS'),
  ('egemen', 'Egemen Qazaqstan', 'https://egemen.kz', 'rss', 'https://egemen.kz/rss', 'kz', 'kz', false, true, 40, 'RSS; сайт тек тақырып, қысқаша және сілтемеге рұқсат береді'),
  ('tengrinews', 'Tengrinews', 'https://tengrinews.kz', 'rss', 'https://tengrinews.kz/news.rss', 'ru', 'kz', false, true, 50, 'RSS (орысша)'),
  ('inform', 'Kazinform', 'https://www.inform.kz', 'rss', 'https://www.inform.kz/rss/ru.xml', 'ru', 'kz', false, true, 60, 'RSS (орысша); қазақша лента бот-қорғанысымен жабық'),
  ('aqmeshit-zhastary', 'Ақмешіт жастары', 'https://aqmeshit-zhastary.kz', 'sitemap', 'https://aqmeshit-zhastary.kz/wp-sitemap.xml', 'kz', 'qyzylorda', false, true, 70, 'RSS өшірулі, сайт картасы'),
  ('syrboyi', 'Сыр бойы', 'https://syrboyi.kz', 'sitemap', 'https://syrboyi.kz/wp-sitemap.xml', 'kz', 'qyzylorda', false, true, 80, 'RSS өшірулі, сайт картасы'),
  ('aqmeshit-aptalygy', 'Ақмешіт апталығы', 'https://aqmeshit-aptalygy.kz', 'sitemap', 'https://aqmeshit-aptalygy.kz/wp-sitemap.xml', 'kz', 'qyzylorda', false, true, 90, 'RSS өшірулі, сайт картасы'),
  ('el', 'El.kz', 'https://el.kz', 'sitemap', 'https://el.kz/sitemap-news.xml', 'kz', 'kz', false, true, 100, 'Жаңалықтар картасы'),
  ('youth', 'Youth.kz', 'https://youth.kz', 'html', 'https://youth.kz/kz', 'kz', 'kz', true, true, 110, 'RSS жоқ, сайт картасы баяу (14 с) — қазақша бөлімнің басты беті талданады'),
  ('youth-ru', 'Youth.kz (орысша)', 'https://youth.kz', 'html', 'https://youth.kz/', 'ru', 'kz', true, true, 115, 'Орысша бөлімнің басты беті талданады'),
  ('baq', 'BAQ.KZ', 'https://baq.kz', 'html', 'https://baq.kz/', 'kz', 'kz', false, false, 200, 'RSS жоқ; бетті талдау — сенімділігі төмен, тексергеннен кейін қосыңыз'),
  ('massaget', 'Massaget.kz', 'https://massaget.kz', 'html', 'https://massaget.kz/', 'kz', 'kz', false, false, 210, 'RSS жоқ; бетті талдау'),
  ('misk', 'Молодёжная информационная служба', 'https://misk.kz', 'html', 'https://misk.kz/ru/', 'ru', 'kz', true, false, 220, 'RSS жоқ; бетті талдау'),
  ('kyzylorda-news', 'Kyzylorda-news.kz', 'https://kyzylorda-news.kz', 'html', 'https://kyzylorda-news.kz/', 'kz', 'qyzylorda', false, true, 230, 'RSS жоқ; басты бет талданады, күні сілтемеден алынады'),
  ('qazvolunteer', 'Qazvolunteer', 'https://qazvolunteer.kz', 'html', 'https://qazvolunteer.kz/kk', 'kz', 'kz', true, false, 240, 'RSS жоқ; соңғы жаңалық 2026 шілде'),
  ('gov', 'Gov.kz', 'https://www.gov.kz', 'html', null, 'kz', 'kz', false, false, 250, 'RSS жоқ; жастар саясаты бөлімінің мекенжайын әкімші енгізуі керек')
on conflict (id) do nothing;

commit;
