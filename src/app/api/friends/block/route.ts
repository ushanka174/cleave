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
  const { error } = await supabase.from("friendships").upsert(
    {
      id: genId(),
      requester_id: me.id,
      addressee_id: targetUserId,
      pair_key: pairKey,
      status: "BLOCKED",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "pair_key" }
  );

  if (error) {
    return NextResponse.json({ error: "Could not block user" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
