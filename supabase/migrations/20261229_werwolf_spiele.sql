create table public.games (
  code text primary key, state jsonb not null, prev jsonb not null default '[]'::jsonb, v integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index games_updated_at_idx on public.games (updated_at);
create table public.photos (
  code text not null references public.games(code) on delete cascade, pid text not null, data text not null, primary key (code, pid)
);
alter table public.games enable row level security;
alter table public.photos enable row level security;
revoke all on public.games, public.photos from anon, authenticated;
grant select, insert, update, delete on public.games, public.photos to service_role;
create extension if not exists pg_cron;
select cron.schedule('werwolf-aufraeumen', '7 * * * *', $$delete from public.games where updated_at < now() - interval '6 hours'$$);
