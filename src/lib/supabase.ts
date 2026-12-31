import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

export type UserStatus = "ONLINE" | "OFFLINE" | "IN_GAME";
export type FriendshipStatus = "PENDING" | "ACCEPTED" | "BLOCKED";
export type GameSessionStatus = "STARTING" | "OPEN" | "FULL" | "CLOSED";

let cachedClient: SupabaseClient | null = null;
let cachedUrl = "";
let cachedKey = "";

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable");
  }
  if (!cachedClient || cachedUrl !== url || cachedKey !== key) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedUrl = url;
    cachedKey = key;
  }
  return cachedClient;
}

export function genId(): string {
  return crypto.randomUUID();
}
