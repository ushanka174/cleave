create table if not exists public.sfoth_users (
  id text primary key,
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  skin jsonb not null default '{"head":"#fcd5b5","torso":"#dc2626","leftArm":"#fcd5b5","rightArm":"#fcd5b5","leftLeg":"#1e293b","rightLeg":"#1e293b","face":"smile","hat":"none","back":"none","weapon":"classic"}'::jsonb,
  prefs jsonb not null default '{"autoJumpMode":"auto","forceShowJoy":false,"muted":false,"camDist":16}'::jsonb,
  score bigint not null default 0,
  kos bigint not null default 0,
  deaths bigint not null default 0,
  best_streak bigint not null default 0,
  created_at timestamptz not null
);

-- Keep defaults aligned when re-running on an existing database
alter table public.sfoth_users
  alter column skin set default '{"head":"#fcd5b5","torso":"#dc2626","leftArm":"#fcd5b5","rightArm":"#fcd5b5","leftLeg":"#1e293b","rightLeg":"#1e293b","face":"smile","hat":"none","back":"none","weapon":"classic"}'::jsonb,
  alter column prefs set default '{"autoJumpMode":"auto","forceShowJoy":false,"muted":false,"camDist":16}'::jsonb;

-- Backfill new skin fields (face, hat, back, weapon) on legacy accounts without overwriting existing choices
update public.sfoth_users
set skin = jsonb_build_object(
  'head', '#fcd5b5',
  'torso', '#dc2626',
  'leftArm', '#fcd5b5',
  'rightArm', '#fcd5b5',
  'leftLeg', '#1e293b',
  'rightLeg', '#1e293b',
  'face', 'smile',
  'hat', 'none',
  'back', 'none',
  'weapon', 'classic'
) || coalesce(skin, '{}'::jsonb)
where skin is null
   or not (skin ? 'face')
   or not (skin ? 'hat')
   or not (skin ? 'back')
   or not (skin ? 'weapon');

-- Backfill default prefs keys on legacy accounts without overwriting existing choices
update public.sfoth_users
set prefs = jsonb_build_object(
  'autoJumpMode', 'auto',
  'forceShowJoy', false,
  'muted', false,
  'camDist', 16
) || coalesce(prefs, '{}'::jsonb)
where prefs is null
   or not (prefs ? 'autoJumpMode')
   or not (prefs ? 'forceShowJoy')
   or not (prefs ? 'muted')
   or not (prefs ? 'camDist');

create index if not exists sfoth_users_score_idx
  on public.sfoth_users(score desc, kos desc, best_streak desc, deaths asc);

create table if not exists public.sfoth_sessions (
  token text primary key,
  user_id text not null references public.sfoth_users(id) on delete cascade,
  expires_at bigint not null
);

create index if not exists sfoth_sessions_user_id_idx
  on public.sfoth_sessions(user_id);

create index if not exists sfoth_sessions_expires_at_idx
  on public.sfoth_sessions(expires_at);

-- Lock down tables so only the Node backend (service_role) can read/write accounts & sessions
alter table public.sfoth_users enable row level security;
alter table public.sfoth_sessions enable row level security;

revoke all on public.sfoth_users from anon, authenticated;
revoke all on public.sfoth_sessions from anon, authenticated;

grant select, insert, update, delete on public.sfoth_users to service_role;
grant select, insert, update, delete on public.sfoth_sessions to service_role;
