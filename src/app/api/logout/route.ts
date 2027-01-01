import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { SESSION_COOKIE, clearSessionCookie, hashSessionToken } from "@/lib/session";

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get(SESSION_COOKIE)?.value;

  if (token) {
    const tokenHash = await hashSessionToken(token);
    const supabase = getSupabaseAdmin();

    const { data: deleted } = await supabase
      .from("auth_sessions")
      .delete()
      .eq("token", tokenHash)
      .select("user_id")
      .maybeSingle();

    if (deleted) {
      const { count } = await supabase
        .from("auth_sessions")
        .select("token", { count: "exact", head: true })
        .eq("user_id", deleted.user_id)
        .gt("expires_at", new Date().toISOString());

      if ((count ?? 0) === 0) {
        await supabase
          .from("users")
          .update({ status: "OFFLINE", last_seen_at: new Date().toISOString() })
          .eq("id", deleted.user_id);
      }
    }
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
