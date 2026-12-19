-- Lobby-based multiplayer schema.
-- Run once in the Supabase SQL editor (Dashboard → SQL → New query).

-- One row per lobby. `game` holds the whole board/turn state while a game is
-- running; `version` is bumped on every write so clients can do optimistic
-- concurrency (update ... where version = <what I read>).
create table if not exists public.codenames_lobbies (
  code        text primary key,
  status      text not null default 'lobby' check (status in ('lobby', 'playing')),
  game        jsonb,
  version     integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One row per player per lobby. Each client only ever writes its own row, so
-- joins / team switches never race with each other.
create table if not exists public.codenames_players (
  lobby_code   text not null references public.codenames_lobbies(code) on delete cascade,
  player_id    text not null,
  name         text not null,
  team         text check (team in ('red', 'blue')),
  is_spymaster boolean not null default false,
  joined_at    timestamptz not null default now(),
  primary key (lobby_code, player_id),
  check (not is_spymaster or team is not null)
);

-- At most one spymaster per team per lobby, enforced by the database.
create unique index if not exists codenames_one_spymaster_per_team
  on public.codenames_players (lobby_code, team)
  where is_spymaster;

-- No auth in this app: anyone with the anon key can read/write.
-- Explicit grants, in case the project was created with new tables not
-- automatically exposed to the Data API.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.codenames_lobbies to anon, authenticated;
grant select, insert, update, delete on public.codenames_players to anon, authenticated;

alter table public.codenames_lobbies enable row level security;
alter table public.codenames_players enable row level security;

drop policy if exists "public access" on public.codenames_lobbies;
create policy "public access" on public.codenames_lobbies
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "public access" on public.codenames_players;
create policy "public access" on public.codenames_players
  for all to anon, authenticated using (true) with check (true);

-- Realtime change feeds for both tables (skips tables already in the publication,
-- so the whole script is safe to re-run).
do $$
declare t text;
begin
  foreach t in array array['codenames_lobbies', 'codenames_players'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
