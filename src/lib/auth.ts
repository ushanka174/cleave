import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export interface AuthUser {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get("session")?.value;

  if (!token) return null;

  const supabase = getSupabaseAdmin();
  const { data: session } = await supabase
    .from("auth_sessions")
    .select("expires_at, user_id")
    .eq("token", token)
    .maybeSingle();

  if (!session || new Date(session.expires_at) < new Date()) return null;

  const { data: user } = await supabase
    .from("users")
    .select("id, username, avatar_url")
    .eq("id", session.user_id)
    .maybeSingle();

  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatar_url ?? null,
  };
}
