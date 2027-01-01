-- Run once in the Supabase SQL Editor after schema.sql
-- 1) Track declined friend requests so spammers cannot bypass the daily limit
do $$ begin
  alter type public.friendship_status add value if not exists 'DECLINED';
exception when duplicate_object then null; end $$;

-- 2) Support external object storage (Cloudflare R2) for scene blobs
alter table public.game_versions
  add column if not exists storage_key text,
  add column if not exists size_bytes integer;

-- 3) Moderation flags on users
alter table public.users
  add column if not exists is_banned boolean not null default false,
  add column if not exists muted_until timestamptz;

-- 4) Basic user/game reporting table
create table if not exists public.reports (
  id text primary key,
  reporter_id text not null references public.users(id) on delete cascade,
  target_type text not null check (target_type in ('USER', 'GAME', 'CHAT')),
  target_id text not null,
  reason text not null,
  details text not null default '',
  status text not null default 'OPEN' check (status in ('OPEN', 'REVIEWED', 'DISMISSED')),
  created_at timestamptz not null default now()
);
create index if not exists reports_status_created_idx on public.reports(status, created_at desc);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, insert, update, delete on public.reports to service_role;
