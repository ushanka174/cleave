import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { makePairKey } from "@/lib/friends";

const bodySchema = z.object({ targetUserId: z.string().min(1) });

export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { targetUserId } = parsed.data;
  if (targetUserId === me.id) {
    return NextResponse.json({ error: "Cannot block yourself" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: target } = await supabase
    .from("users")
    .select("id")
    .eq("id", targetUserId)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const pairKey = makePairKey(me.id, targetUserId);
  const { data: existing } = await supabase
    .from("friendships")
    .select("id, status, requester_id")
    .eq("pair_key", pairKey)
    .maybeSingle();

  if (existing?.status === "BLOCKED") {
    return NextResponse.json({ ok: true });
  }

  const now = new Date().toISOString();
  const { error } = existing
    ? await supabase
        .from("friendships")
        .update({ requester_id: me.id, addressee_id: targetUserId, status: "BLOCKED", updated_at: now })
        .eq("id", existing.id)
    : await supabase.from("friendships").insert({
        id: genId(),
        requester_id: me.id,
        addressee_id: targetUserId,
        pair_key: pairKey,
        status: "BLOCKED",
        updated_at: now,
      });

  if (error) {
    return NextResponse.json({ error: "Could not block user" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
