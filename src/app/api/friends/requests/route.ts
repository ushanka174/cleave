import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const [incomingRes, outgoingRes] = await Promise.all([
    supabase
      .from("friendships")
      .select("id, requester_id, created_at")
      .eq("addressee_id", me.id)
      .eq("status", "PENDING")
      .order("created_at", { ascending: false }),
    supabase
      .from("friendships")
      .select("id, addressee_id, created_at")
      .eq("requester_id", me.id)
      .eq("status", "PENDING")
      .order("created_at", { ascending: false }),
  ]);

  const userIds = [
    ...new Set([
      ...(incomingRes.data ?? []).map((r) => r.requester_id),
      ...(outgoingRes.data ?? []).map((r) => r.addressee_id),
    ]),
  ];

  const usersRes =
    userIds.length > 0
      ? await supabase.from("users").select("id, username, avatar_url").in("id", userIds)
      : { data: [] as Array<{ id: string; username: string; avatar_url: string | null }> };

  const userMap = new Map(
    (usersRes.data ?? []).map((u) => [
      u.id,
      { id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null },
    ])
  );

  return NextResponse.json({
    incoming: (incomingRes.data ?? []).map((r) => ({
      id: r.id,
      user: userMap.get(r.requester_id) ?? { id: r.requester_id, username: "Unknown", avatarUrl: null },
      createdAt: r.created_at,
    })),
    outgoing: (outgoingRes.data ?? []).map((r) => ({
      id: r.id,
      user: userMap.get(r.addressee_id) ?? { id: r.addressee_id, username: "Unknown", avatarUrl: null },
      createdAt: r.created_at,
    })),
  });
}
