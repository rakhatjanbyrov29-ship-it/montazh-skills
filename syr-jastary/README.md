# Сыр жастары — Облыстық жастар ресурстық орталығының сайты

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui (Base UI) · GSAP · Lenis · Supabase (Postgres, Auth + TOTP 2FA, Storage, RLS).

Тілдер: қазақша (`/kz`, негізгі) және орысша (`/ru`). Жарық және қараңғы тақырып бар. `prefers-reduced-motion` баптауы ескеріледі.

## Құрылымы
```
src/app/[lang]/          жария беттер (басты бет, жаңалықтар, іс-шаралар, мүмкіндіктер, конструктор беттері)
src/app/admin/           админ-панель (кіру, 2FA, мазмұн, бет конструкторы)
src/app/api/ai/          SYR AI серверлік маршруты (әдепкіде өшірулі)
src/content/org.ts       ресми мәтіндер (база қосылғанға дейін қолданылады)
src/data/kyzylorda-map.json  8 аумақ картасы (geoBoundaries/OSM, Natural Earth)
supabase/migrations/     SQL схема, RLS, бастапқы деректер
supabase/tests/          миграция мен RLS тесттері (жергілікті Postgres)
tests/e2e/               Playwright тесттері (функционал + axe қолжетімділік)
docs/                    Supabase, owner аккаунты, deploy, админ нұсқаулығы
```

## Іске қосу
```bash
npm install
cp .env.example .env.local   # мәндерін толтырыңыз (бос қалса да сайт ашылады)
npm run dev                  # http://localhost:3000
```

## Тексерулер
```bash
npm run lint
npm run typecheck
npm run build
npm run test:e2e   # алдымен npm run build
npm run test:db    # жергілікті PostgreSQL керек
```

## Қауіпсіздік
- Құпия кілттер кодта жоқ. Браузерге тек Supabase-тің `anon` кілті жіберіледі, ал деректерді RLS қорғайды.
- `service_role` кілті қолданылмайды.
- Админ құқығын деректер базасы тексереді: рөл (`editor`/`admin`/`owner`) **және** 2FA (`aal2`) болуы керек. Серверде де, интерфейсте де қосымша тексеріс бар.
- Келуші тек өтініш пен тіркелім жібере алады. Оларды оқи алмайды және күйін өзгерте алмайды.
- Формалар zod арқылы тексеріледі. Спамнан қорғау үшін жасырын өріс пен уақыт тексерісі бар.

## Мазмұн ережелері
Ойдан шығарылған жаңалық, іс-шара, жетістік, пікір, байланыс және статистика жоқ. Бос бөлімдерде «Жақында» деген жазба тұрады немесе бөлім мүлде көрсетілмейді. Орысша мәтіндер аударма, оларды ресми жарияламас бұрын орталық тексеруі керек.

Толығырақ: [docs/SUPABASE.md](docs/SUPABASE.md), [docs/OWNER.md](docs/OWNER.md), [docs/DEPLOY.md](docs/DEPLOY.md), [docs/ADMIN.md](docs/ADMIN.md), [docs/TESTS.md](docs/TESTS.md).
