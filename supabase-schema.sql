create table if not exists public.sfoth_users (
  id text primary key,
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  skin jsonb not null default '{}'::jsonb,
  prefs jsonb not null default '{}'::jsonb,
  score bigint not null default 0,
  kos bigint not null default 0,
  deaths bigint not null default 0,
  best_streak bigint not null default 0,
  created_at timestamptz not null
);

create table if not exists public.sfoth_sessions (
  token text primary key,
  user_id text not null references public.sfoth_users(id) on delete cascade,
  expires_at bigint not null
);

create index if not exists sfoth_sessions_user_id_idx
  on public.sfoth_sessions(user_id);

alter table public.sfoth_users enable row level security;
alter table public.sfoth_sessions enable row level security;

grant select, insert, update, delete on public.sfoth_users to service_role;
grant select, insert, update, delete on public.sfoth_sessions to service_role;
