import { getSupabaseAdmin } from "@/lib/supabase";
import { APP_CONFIG } from "@/lib/constants";

export const FRIEND_REQUEST_DAILY_LIMIT = APP_CONFIG.friendRequestDailyLimit;

export function makePairKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(":");
}

export async function getAcceptedFriendIds(userId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "ACCEPTED")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

  return (data ?? []).map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id));
}

export async function countRequestsLast24h(userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const supabase = getSupabaseAdmin();
  const { count } = await supabase
    .from("friendships")
    .select("id", { count: "exact", head: true })
    .eq("requester_id", userId)
    .gte("created_at", since)
    .in("status", ["PENDING", "ACCEPTED", "DECLINED"]);

  return count ?? 0;
}

// Stateless Supabase Realtime broadcast (works inside Cloudflare Workers with zero WS server)
export async function emitRealtimeEvent(
  targetUserIds: string[],
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || targetUserIds.length === 0) return;

  try {
    const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        messages: targetUserIds.map((uid) => ({
          topic: `user:${uid}`,
          event,
          payload,
        })),
      }),
    });
    if (!res.ok) {
      console.warn(`emitRealtimeEvent(${event}) failed with status ${res.status}`);
    }
  } catch (err) {
    console.warn(`emitRealtimeEvent(${event}) error:`, err);
  }
}
