# «Сыр жастары» на Cloudflare Workers (бесплатный тариф)

Сайт собирается под Cloudflare через OpenNext (`@opennextjs/cloudflare`).
Сайт на Netlify продолжает работать, его настройки (`netlify.toml`) не менялись.
Сбор новостей в GitHub Actions пишет прямо в Supabase и от хостинга не зависит.

## Что добавлено

| Файл | Зачем |
|---|---|
| `wrangler.jsonc` | настройки Worker: имя `syr-jastary`, `nodejs_compat`, статические файлы |
| `open-next.config.ts` | настройки OpenNext (без платных R2/KV/Durable Objects) |
| `cloudflare/worker.ts` | точка входа: Next.js + кэш публичных страниц |
| `src/lib/edge-cache.ts` | правила кэша (что кэшировать, на сколько) + тесты |
| `playwright.cf.config.ts` | те же e2e-тесты, но в среде Cloudflare (workerd) |

Команды: `npm run cf:build` (сборка), `npm run cf:preview` (локальный запуск),
`npm run test:e2e:cf` (тесты в workerd после `cf:build`), `npm run cf:deploy`.

## Кэш и лимит CPU 10 мс

На бесплатном тарифе один запрос может занимать не больше 10 мс процессора.
Сборка страницы Next.js занимает больше (замер: 20–90 мс), а отдача
готовой страницы из кэша — 2–7 мс. Поэтому:

- `/kz/...`, `/ru/...`, `sitemap.xml`, `robots.txt` хранятся в кэше Cloudflare;
  страница старше 60 с отдаётся сразу, а новая собирается в фоне — как ISR
  (`revalidate = 60`) на Netlify;
- пока страница пересобирается в фоне, остальные посетители получают кэш —
  одна страница пересобирается один раз, а не на каждый запрос;
- картинки `/_next/image` кэшируются на сутки;
- `/admin`, `/api`, вход, 2FA, server actions, POST-запросы и ответы с cookie
  **никогда** не кэшируются.

Проверить в браузере: заголовок ответа `x-edge-cache` = `MISS` / `HIT` / `STALE`.

## Подключение (делает владелец, шаг за шагом)

Ключи вписываются только в панели Cloudflare. В чат и в GitHub их не отправлять.

1. Откройте dash.cloudflare.com → **Workers & Pages** → **Create** →
   **Import a repository** → подключите GitHub и выберите `montazh-skills`.
2. Настройки проекта:
   - **Project name**: `syr-jastary` (должно совпадать с `wrangler.jsonc`);
   - **Root directory** (Advanced settings → Path): `syr-jastary`;
   - **Build command**: `npx opennextjs-cloudflare build`;
   - **Deploy command**: `npx opennextjs-cloudflare deploy`.
3. **Build variables** (переменные сборки — нужны, потому что Next.js
   вшивает их при сборке):
   - `NEXT_PUBLIC_SUPABASE_URL` — адрес проекта Supabase;
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — publishable (anon) ключ, тот же, что в Netlify;
   - `NEXT_PUBLIC_SITE_URL` = `https://syr-jastary.netlify.app`
     (пока основной сайт — Netlify; так поисковики не увидят дубль);
   - `NODE_VERSION` = `22`.
4. Нажмите **Deploy**. Первая сборка займёт 2–4 минуты.
5. После сборки: проект → **Settings** → **Variables and Secrets** → добавьте
   для работы сайта (Runtime):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (тип **Secret**);
   - `AI_API_KEY` (тип **Secret**) и `AI_MODEL` — только если AI-помощник
     включён на Netlify.
   Если при создании нельзя выбрать ветку, Cloudflare сначала соберёт `main`.
   В `main` нет папки `syr-jastary`, поэтому эта сборка безопасно
   завершится ошибкой и ничего не опубликует. **Retry build** не нажимать.
6. **Settings** → **Build** → **Branch control**:
   - **Production branch**: `claude/syr-cloudflare`;
   - **Builds for non-production branches**: выключить
     (иначе каждый коммит в репозиторий запускает сборку);
   - **Build watch paths** → Include: `syr-jastary/*`.
   После сохранения первая настоящая сборка запускается новым коммитом
   в `claude/syr-cloudflare`.
7. Адрес для проверки: `https://syr-jastary.rakhatjanbyrov29.workers.dev`.

Supabase менять не нужно: вход идёт по паролю и коду 2FA, без писем-ссылок.

## Что проверить на тестовом адресе

1. `/kz` и `/ru`, новости с фильтрами, события, проекты, переключатель языка, тёмная тема.
2. `/admin` → вход → код 2FA → панель. Сохранить черновик новости и удалить его.
3. Загрузка фото до 1 МБ (см. замечание ниже).
4. Cloudflare → проект → **Metrics**: график **CPU time** и **Errors**.
   Ошибка `1102` («Worker exceeded resource limits») означает, что запросу
   не хватило 10 мс процессора.

## Известные ограничения

- **CPU 10 мс.** Публичные страницы почти всегда отдаются из кэша. Но
  `/admin` не кэшируется (так и должно быть), и каждая страница админки
  собирается заново — это 20+ мс. Работает ли это на бесплатном тарифе,
  покажет только реальный запуск (п. 4 выше). Если будут ошибки 1102 —
  админкой продолжают пользоваться на Netlify (база общая).
- **Сжатие картинок.** Без платного Cloudflare Images фото отдаются в
  исходном размере (но кэшируются на сутки). Фото сайта уже в лёгком webp.
- **Загрузка фото больше 1 МБ** не проходит и на Netlify: у Next.js лимит
  1 МБ на server action по умолчанию. Это старая проблема, не связанная с переносом.
- Изменения из админки появляются на сайте с задержкой до ~60 с (как ISR на Netlify).
