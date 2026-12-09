-- Kavach keeps almost nothing. No audio, no transcripts, no names of callers.
-- A "circle" is one protected parent and the family members who get alerts.
-- Only the server reads these tables: row level security is on and no client role has a grant.

-- The circle's secret key lives only in the share link; the database keeps its hash.
create table public.circles (
  id          uuid primary key default gen_random_uuid(),
  key_hash    text not null unique,
  parent_name text not null check (char_length(parent_name) between 1 and 40),
  lang        text not null check (lang in ('en', 'hi')),
  created_at  timestamptz not null default now()
);

-- A family member's phone: its Web Push address, nothing else about them.
create table public.guardians (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index guardians_circle_idx on public.guardians (circle_id);

-- What the family sees later: when a warning fired and which script it was.
create table public.circle_events (
  id        bigint generated always as identity primary key,
  circle_id uuid not null references public.circles (id) on delete cascade,
  kind      text not null check (kind in ('red', 'hung_up', 'test')),
  pattern   text not null default 'none' check (char_length(pattern) <= 40),
  at        timestamptz not null default now()
);
create index circle_events_circle_at_idx on public.circle_events (circle_id, at desc);

-- Daily ceilings on the paid AWS calls. Callers are a salted hash of the IP, reset daily.
create table public.usage_counters (
  day    date not null,
  bucket text not null,
  action text not null,
  count  integer not null default 0,
  primary key (day, bucket, action)
);

alter table public.circles enable row level security;
alter table public.guardians enable row level security;
alter table public.circle_events enable row level security;
alter table public.usage_counters enable row level security;
