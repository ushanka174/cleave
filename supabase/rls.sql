-- Run in Supabase SQL Editor AFTER `npm run db:push`.
-- Locks down all tables so only the backend (Prisma / service_role) can read/write them.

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
