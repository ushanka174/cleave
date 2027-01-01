import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { APP_CONFIG } from "@/lib/constants";

const SESSION_DAYS = APP_CONFIG.sessionDays;
export const SESSION_COOKIE = "session";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashSessionToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

export async function createSession(userId: string) {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const token = toBase64Url(raw);
  const tokenHash = await hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("auth_sessions").insert({
    token: tokenHash,
    user_id: userId,
    expires_at: expiresAt.toISOString(),
  });
  if (error) throw error;
  return { token, expiresAt };
}

export function attachSessionCookie(res: NextResponse, token: string, expiresAt: Date) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
