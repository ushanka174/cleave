import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const reportSchema = z.object({
  targetType: z.enum(["USER", "GAME", "CHAT"]),
  targetId: z.string().min(1).max(128),
  reason: z.string().trim().min(3).max(80),
  details: z.string().trim().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`report:${me.id}:${getClientIp(req)}`, 10, 60 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Too many reports submitted" }, { status: 429 });
  }

  const parsed = reportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("reports").insert({
    id: genId(),
    reporter_id: me.id,
    target_type: parsed.data.targetType,
    target_id: parsed.data.targetId,
    reason: parsed.data.reason,
    details: parsed.data.details ?? "",
  });

  if (error) {
    return NextResponse.json({ error: "Failed to submit report" }, { status: 500 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
