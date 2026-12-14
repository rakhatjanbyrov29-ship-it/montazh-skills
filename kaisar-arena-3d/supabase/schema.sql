-- ЧЕРНОВИК для следующих этапов. НЕ ПРИМЕНЁН ни к одной базе.
-- KAISAR ARENA 3D: места, матчи, цены, бронирования.

create table if not exists sectors (
  id text primary key,                 -- 'A1' … 'D5'
  stand text not null check (stand in ('A','B','C','D')),
  zone text not null
);

create table if not exists seats (
  id text primary key,                 -- 'A3-R05-S12'
  sector_id text not null references sectors(id),
  row_no int not null,
  seat_no int not null,
  is_press boolean not null default false,
  unique (sector_id, row_no, seat_no)
);

create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  home text not null,
  away text not null,
  kickoff timestamptz not null
);

create table if not exists seat_prices (
  match_id uuid references matches(id) on delete cascade,
  sector_id text references sectors(id),
  price_kzt int not null check (price_kzt >= 0),
  primary key (match_id, sector_id)
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id) on delete cascade,
  seat_id text not null references seats(id),
  user_id uuid not null references auth.users(id),
  status text not null default 'reserved' check (status in ('reserved','sold','cancelled')),
  expires_at timestamptz,
  qr_token text unique,
  created_at timestamptz not null default now()
);

-- одно место на один матч — только одна активная бронь (защита от двойного бронирования)
create unique index if not exists bookings_one_active_per_seat
  on bookings (match_id, seat_id) where status in ('reserved','sold');

alter table sectors enable row level security;
alter table seats enable row level security;
alter table matches enable row level security;
alter table seat_prices enable row level security;
alter table bookings enable row level security;

create policy "public read sectors" on sectors for select using (true);
create policy "public read seats" on seats for select using (true);
create policy "public read matches" on matches for select using (true);
create policy "public read prices" on seat_prices for select using (true);
create policy "own bookings" on bookings for select using (auth.uid() = user_id);
create policy "create own booking" on bookings for insert with check (auth.uid() = user_id);
-- занятость мест для всех — через view/функцию без персональных данных (следующий этап)
