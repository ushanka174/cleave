import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "ACCEPTED")
    .or(`requester_id.eq.${me.id},addressee_id.eq.${me.id}`);

  if (error) {
    return NextResponse.json({ error: "Failed to load friends" }, { status: 500 });
  }

  const friendIds = (rows ?? []).map((r) => (r.requester_id === me.id ? r.addressee_id : r.requester_id));
  if (friendIds.length === 0) {
    return NextResponse.json({ friends: [] });
  }

  const [usersRes, membershipsRes] = await Promise.all([
    supabase
      .from("users")
      .select("id, username, avatar_url, status, last_seen_at")
      .in("id", friendIds),
    supabase
      .from("session_players")
      .select("user_id, session_id, joined_at")
      .in("user_id", friendIds)
      .order("joined_at", { ascending: false }),
  ]);

  const latestMembershipByUser = new Map<string, { session_id: string }>();
  for (const m of membershipsRes.data ?? []) {
    if (!latestMembershipByUser.has(m.user_id)) {
      latestMembershipByUser.set(m.user_id, { session_id: m.session_id });
    }
  }

  const sessionIds = [...new Set([...latestMembershipByUser.values()].map((v) => v.session_id))];
  const sessionsRes =
    sessionIds.length > 0
      ? await supabase
          .from("game_sessions")
          .select("id, status, game_id")
          .in("id", sessionIds)
      : { data: [] as Array<{ id: string; status: string; game_id: string }> };

  const sessionMap = new Map((sessionsRes.data ?? []).map((s) => [s.id, s]));
  const gameIds = [...new Set((sessionsRes.data ?? []).map((s) => s.game_id))];
  const gamesRes =
    gameIds.length > 0
      ? await supabase.from("games").select("id, title, thumbnail_url").in("id", gameIds)
      : { data: [] as Array<{ id: string; title: string; thumbnail_url: string | null }> };

  const gameMap = new Map((gamesRes.data ?? []).map((g) => [g.id, g]));

  const friends = (usersRes.data ?? []).map((f) => {
    const m = latestMembershipByUser.get(f.id);
    const active = m ? sessionMap.get(m.session_id) : undefined;
    const game = active ? gameMap.get(active.game_id) : undefined;
    const currentGame =
      f.status === "IN_GAME" && active && active.status !== "CLOSED" && game
        ? {
            sessionId: active.id,
            id: game.id,
            title: game.title,
            thumbnailUrl: game.thumbnail_url ?? null,
          }
        : null;

    return {
      id: f.id,
      username: f.username,
      avatarUrl: f.avatar_url ?? null,
      status: f.status,
      lastSeenAt: f.last_seen_at,
      currentGame,
    };
  });

  return NextResponse.json({ friends });
}
