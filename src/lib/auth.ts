import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { SESSION_COOKIE, hashSessionToken } from "@/lib/session";

export interface AuthUser {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get(SESSION_COOKIE)?.value;

  if (!token) return null;

  const tokenHash = await hashSessionToken(token);
  const supabase = getSupabaseAdmin();

  const { data: session } = await supabase
    .from("auth_sessions")
    .select("expires_at, users ( id, username, avatar_url )")
    .eq("token", tokenHash)
    .maybeSingle();

  if (!session || new Date(session.expires_at) < new Date()) return null;

  const user = Array.isArray(session.users) ? session.users[0] : session.users;
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatar_url ?? null,
  };
}
