-- Accounts and match history for Wizard Duel. Paste into the Supabase SQL editor and run. Safe to run again.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 24 and name ~ '\S'),
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  -- Made by the browser, so sending the same match twice can't count it twice
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  played_at timestamptz not null,
  hero text not null check (char_length(hero) between 1 and 40),
  rival text not null check (char_length(rival) between 1 and 40),
  outcome text not null check (outcome in ('win', 'loss')),
  -- Seconds
  duration real not null check (duration >= 0 and duration < 86400),
  official boolean not null,
  rating smallint check (rating in (-1, 1)),
  note text not null default '' check (char_length(note) <= 500),
  config jsonb check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 32768),
  -- Cheats, game speed and the like, in words
  tweaks jsonb not null default '[]' check (jsonb_typeof(tweaks) = 'array' and octet_length(tweaks::text) <= 4096),
  stats jsonb not null default '{}' check (jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 32768),
  -- One sample a second. Kept apart from stats because it's by far the biggest part
  timeline jsonb not null default '[]' check (jsonb_typeof(timeline) = 'array' and octet_length(timeline::text) <= 262144),
  created_at timestamptz not null default now()
);

create index if not exists matches_user_played on public.matches (user_id, played_at desc, id);

-- Nobody signed out gets anything. Signed in, the policies below narrow it down to your own rows
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
revoke all on public.profiles, public.matches from anon, authenticated;
grant select, insert, update on public.profiles, public.matches to authenticated;

drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Create own profile" on public.profiles;
create policy "Create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Change own profile" on public.profiles;
create policy "Change own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Read own matches" on public.matches;
create policy "Read own matches" on public.matches for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Add own matches" on public.matches;
create policy "Add own matches" on public.matches for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Change own matches" on public.matches;
create policy "Change own matches" on public.matches for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
