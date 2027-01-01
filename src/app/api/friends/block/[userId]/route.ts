import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { makePairKey } from "@/lib/friends";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const pairKey = makePairKey(me.id, userId);
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("friendships")
    .select("id, status, requester_id")
    .eq("pair_key", pairKey)
    .maybeSingle();

  if (!existing || existing.status !== "BLOCKED") {
    return NextResponse.json({ error: "Block not found" }, { status: 404 });
  }
  if (existing.requester_id !== me.id) {
    return NextResponse.json({ error: "Only the user who created the block can remove it" }, { status: 403 });
  }

  await supabase.from("friendships").delete().eq("id", existing.id);
  return NextResponse.json({ ok: true });
}
