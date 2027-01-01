import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { hashPassword } from "@/lib/password";
import { attachSessionCookie, createSession } from "@/lib/session";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be 20 characters or fewer")
    .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export async function POST(req: NextRequest) {
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = Object.values(parsed.error.flatten().fieldErrors)[0]?.[0];
    return NextResponse.json({ error: first ?? "Invalid input" }, { status: 400 });
  }

  const username = parsed.data.username;
  const usernameKey = username.toLowerCase();
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("username_key", usernameKey)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "That username is already taken" }, { status: 409 });
  }

  const { data: user, error } = await supabase
    .from("users")
    .insert({
      id: genId(),
      username,
      username_key: usernameKey,
      password_hash: await hashPassword(parsed.data.password),
      status: "ONLINE",
      last_seen_at: new Date().toISOString(),
    })
    .select("id, username, avatar_url, status")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "That username is already taken" }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not create account" }, { status: 500 });
  }

  const { token, expiresAt } = await createSession(user.id);
  const res = NextResponse.json(
    {
      user: {
        id: user.id,
        username: user.username,
        avatarUrl: user.avatar_url ?? null,
        status: user.status,
      },
    },
    { status: 201 }
  );
  attachSessionCookie(res, token, expiresAt);
  return res;
}
