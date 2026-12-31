import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { emitRealtimeEvent } from "@/lib/friends";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: friendship } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status")
    .eq("id", id)
    .maybeSingle();

  if (!friendship || friendship.status !== "PENDING") {
    return NextResponse.json({ error: "Pending request not found" }, { status: 404 });
  }
  if (friendship.addressee_id !== me.id) {
    return NextResponse.json({ error: "Only the recipient can accept" }, { status: 403 });
  }

  const { data: updated, error } = await supabase
    .from("friendships")
    .update({ status: "ACCEPTED", updated_at: new Date().toISOString() })
    .eq("id", friendship.id)
    .select("id, status, updated_at")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: "Could not accept request" }, { status: 500 });
  }

  const [meRes, reqRes] = await Promise.all([
    supabase.from("users").select("id, username, avatar_url, status").eq("id", me.id).maybeSingle(),
    supabase
      .from("users")
      .select("id, username, avatar_url, status")
      .eq("id", friendship.requester_id)
      .maybeSingle(),
  ]);

  const meWithStatus = meRes.data
    ? {
        id: meRes.data.id,
        username: meRes.data.username,
        avatarUrl: meRes.data.avatar_url ?? null,
        status: meRes.data.status,
      }
    : null;

  const requester = reqRes.data
    ? {
        id: reqRes.data.id,
        username: reqRes.data.username,
        avatarUrl: reqRes.data.avatar_url ?? null,
        status: reqRes.data.status,
      }
    : null;

  await emitRealtimeEvent([friendship.requester_id], "friend:accepted", {
    friendshipId: updated.id,
    friend: meWithStatus,
  });

  return NextResponse.json({
    friendship: { id: updated.id, status: updated.status, updatedAt: updated.updated_at },
    friend: requester,
  });
}
