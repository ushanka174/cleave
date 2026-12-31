import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { SESSION_COOKIE, clearSessionCookie } from "@/lib/session";

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get(SESSION_COOKIE)?.value;

  if (token) {
    const supabase = getSupabaseAdmin();
    const { data: session } = await supabase
      .from("auth_sessions")
      .select("user_id")
      .eq("token", token)
      .maybeSingle();

    await supabase.from("auth_sessions").delete().eq("token", token);

    if (session) {
      await supabase
        .from("users")
        .update({ status: "OFFLINE", last_seen_at: new Date().toISOString() })
        .eq("id", session.user_id);
    }
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
