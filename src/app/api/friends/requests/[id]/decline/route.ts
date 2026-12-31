import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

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
  if (friendship.addressee_id !== me.id && friendship.requester_id !== me.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await supabase.from("friendships").delete().eq("id", friendship.id);
  return NextResponse.json({ ok: true });
}
