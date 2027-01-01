import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { hashPassword, needsRehash, verifyPassword } from "@/lib/password";
import { attachSessionCookie, createSession } from "@/lib/session";

const DUMMY_HASH =
  "pbkdf2$100000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter your username and password" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: user } = await supabase
    .from("users")
    .select("id, username, avatar_url, status, password_hash")
    .eq("username_key", parsed.data.username.toLowerCase())
    .maybeSingle();

  const hashToCheck = user?.password_hash ?? DUMMY_HASH;
  const passwordOk = await verifyPassword(parsed.data.password, hashToCheck);

  if (!user || !user.password_hash || !passwordOk) {
    return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
  }

  const updatePayload: Record<string, unknown> = {
    status: "ONLINE",
    last_seen_at: new Date().toISOString(),
  };
  if (needsRehash(user.password_hash)) {
    updatePayload.password_hash = await hashPassword(parsed.data.password);
  }

  const { data: updatedUser } = await supabase
    .from("users")
    .update(updatePayload)
    .eq("id", user.id)
    .select("id, username, avatar_url, status")
    .single();

  const { token, expiresAt } = await createSession(user.id);
  const res = NextResponse.json({
    user: {
      id: updatedUser?.id ?? user.id,
      username: updatedUser?.username ?? user.username,
      avatarUrl: updatedUser?.avatar_url ?? user.avatar_url ?? null,
      status: updatedUser?.status ?? "ONLINE",
    },
  });
  attachSessionCookie(res, token, expiresAt);
  return res;
}
