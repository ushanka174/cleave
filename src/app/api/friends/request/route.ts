import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import {
  FRIEND_REQUEST_DAILY_LIMIT,
  countRequestsLast24h,
  emitRealtimeEvent,
  makePairKey,
} from "@/lib/friends";

const bodySchema = z
  .object({
    targetUserId: z.string().min(1).optional(),
    username: z.string().min(1).max(32).optional(),
  })
  .refine((d) => Boolean(d.targetUserId || d.username), {
    message: "Provide targetUserId or username",
  });

export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: target } = parsed.data.targetUserId
    ? await supabase
        .from("users")
        .select("id, username, avatar_url")
        .eq("id", parsed.data.targetUserId)
        .maybeSingle()
    : await supabase
        .from("users")
        .select("id, username, avatar_url")
        .eq("username_key", parsed.data.username!.trim().toLowerCase())
        .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.id === me.id) {
    return NextResponse.json(
      { error: "Cannot send a friend request to yourself" },
      { status: 400 }
    );
  }

  const sentToday = await countRequestsLast24h(me.id);
  if (sentToday >= FRIEND_REQUEST_DAILY_LIMIT) {
    return NextResponse.json(
      { error: `Daily friend request limit (${FRIEND_REQUEST_DAILY_LIMIT}) reached` },
      { status: 429 }
    );
  }

  const pairKey = makePairKey(me.id, target.id);
  const { data: existing } = await supabase
    .from("friendships")
    .select("id, status")
    .eq("pair_key", pairKey)
    .maybeSingle();

  if (existing) {
    if (existing.status === "ACCEPTED") {
      return NextResponse.json({ error: "Already friends" }, { status: 409 });
    }
    if (existing.status === "PENDING") {
      return NextResponse.json({ error: "Friend request already pending" }, { status: 409 });
    }
    if (existing.status === "BLOCKED") {
      return NextResponse.json({ error: "Unable to send friend request" }, { status: 403 });
    }
  }

  const { data: request, error } = await supabase
    .from("friendships")
    .insert({
      id: genId(),
      requester_id: me.id,
      addressee_id: target.id,
      pair_key: pairKey,
      status: "PENDING",
    })
    .select("id, status, created_at, addressee_id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Friend request already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not send friend request" }, { status: 500 });
  }

  await emitRealtimeEvent([target.id], "friend:request", {
    requestId: request.id,
    from: { id: me.id, username: me.username, avatarUrl: me.avatarUrl },
    createdAt: request.created_at,
  });

  return NextResponse.json(
    {
      request: {
        id: request.id,
        status: request.status,
        createdAt: request.created_at,
        addresseeId: request.addressee_id,
      },
    },
    { status: 201 }
  );
}
