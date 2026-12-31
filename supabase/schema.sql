-- Run once in the Supabase SQL Editor (replaces Prisma schema + migrations).
-- Creates all Cleave tables and locks them down so only the backend service_role can access them.

do $$ begin
  create type public.user_status as enum ('ONLINE', 'OFFLINE', 'IN_GAME');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.friendship_status as enum ('PENDING', 'ACCEPTED', 'BLOCKED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.game_session_status as enum ('STARTING', 'OPEN', 'FULL', 'CLOSED');
exception when duplicate_object then null; end $$;

create table if not exists public.users (
  id text primary key,
  username text not null unique,
  username_key text not null unique,
  password_hash text,
  avatar_url text,
  status public.user_status not null default 'OFFLINE',
  last_seen_at timestamptz,
  skin jsonb,
  prefs jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.auth_sessions (
  token text primary key,
  user_id text not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists auth_sessions_user_id_idx on public.auth_sessions(user_id);
create index if not exists auth_sessions_expires_at_idx on public.auth_sessions(expires_at);

create table if not exists public.friendships (
  id text primary key,
  requester_id text not null references public.users(id) on delete cascade,
  addressee_id text not null references public.users(id) on delete cascade,
  pair_key text not null unique,
  status public.friendship_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists friendships_requester_status_idx on public.friendships(requester_id, status);
create index if not exists friendships_addressee_status_idx on public.friendships(addressee_id, status);
create index if not exists friendships_requester_created_idx on public.friendships(requester_id, created_at);

create table if not exists public.games (
  id text primary key,
  owner_id text not null references public.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  thumbnail_url text,
  is_published boolean not null default false,
  current_version_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists games_owner_id_idx on public.games(owner_id);
create index if not exists games_published_updated_idx on public.games(is_published, updated_at desc);

create table if not exists public.game_versions (
  id text primary key,
  game_id text not null references public.games(id) on delete cascade,
  scene_data jsonb not null,
  label text,
  created_at timestamptz not null default now()
);
create index if not exists game_versions_game_created_idx on public.game_versions(game_id, created_at desc);

alter table public.games
  drop constraint if exists games_current_version_id_fkey;
alter table public.games
  add constraint games_current_version_id_fkey
  foreign key (current_version_id) references public.game_versions(id) on delete set null;

create table if not exists public.game_sessions (
  id text primary key,
  game_id text not null references public.games(id) on delete cascade,
  host_user_id text not null references public.users(id) on delete cascade,
  status public.game_session_status not null default 'OPEN',
  max_players integer not null default 24,
  server_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists game_sessions_game_status_idx on public.game_sessions(game_id, status);

create table if not exists public.session_players (
  session_id text not null references public.game_sessions(id) on delete cascade,
  user_id text not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists session_players_user_id_idx on public.session_players(user_id);

-- Lock down Row Level Security so only backend service_role can read/write
alter table public.users enable row level security;
alter table public.auth_sessions enable row level security;
alter table public.friendships enable row level security;
alter table public.games enable row level security;
alter table public.game_versions enable row level security;
alter table public.game_sessions enable row level security;
alter table public.session_players enable row level security;

revoke all on public.users from anon, authenticated;
revoke all on public.auth_sessions from anon, authenticated;
revoke all on public.friendships from anon, authenticated;
revoke all on public.games from anon, authenticated;
revoke all on public.game_versions from anon, authenticated;
revoke all on public.game_sessions from anon, authenticated;
revoke all on public.session_players from anon, authenticated;

grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.auth_sessions to service_role;
grant select, insert, update, delete on public.friendships to service_role;
grant select, insert, update, delete on public.games to service_role;
grant select, insert, update, delete on public.game_versions to service_role;
grant select, insert, update, delete on public.game_sessions to service_role;
grant select, insert, update, delete on public.session_players to service_role;
