import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

const bioSchema = z.object({
  bio: z.string().max(280),
});

// PATCH /api/me/bio — update authenticated user's profile biography
export async function PATCH(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bioSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Bio must be 280 characters or less" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("users")
    .update({ bio: parsed.data.bio.trim() })
    .eq("id", me.id);

  if (error) {
    return NextResponse.json(
      { error: "Could not save bio. Apply supabase/migrations/002_user_bio.sql if needed." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, bio: parsed.data.bio.trim() });
}
