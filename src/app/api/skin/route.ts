import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

const DEFAULT_SKIN = {
  head: "#fcd5b5",
  torso: "#dc2626",
  leftArm: "#fcd5b5",
  rightArm: "#fcd5b5",
  leftLeg: "#1e293b",
  rightLeg: "#1e293b",
  face: "smile",
  hat: "none",
  back: "none",
};

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const skinSchema = z.object({
  head: hexColor,
  torso: hexColor,
  leftArm: hexColor,
  rightArm: hexColor,
  leftLeg: hexColor,
  rightLeg: hexColor,
  face: z.enum(["smile", "grin", "cool", "wink", "smug", "angry", "surprised", "happy", "sleepy", "hurt"]),
  hat: z.enum(["none", "hood", "crown", "winghelm", "tophat", "cap", "wizard", "halo", "bandana", "horns"]),
  back: z.enum(["none", "cape", "wings", "darkwings", "katana", "shield", "jetpack"]),
});

export async function GET(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ skin: DEFAULT_SKIN });

  const supabase = getSupabaseAdmin();
  const { data: user } = await supabase
    .from("users")
    .select("skin")
    .eq("id", me.id)
    .maybeSingle();

  return NextResponse.json({
    skin: { ...DEFAULT_SKIN, ...(user?.skin as Record<string, unknown> | null) },
  });
}

export async function PUT(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Log in to save your avatar" }, { status: 401 });

  const parsed = skinSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid avatar settings" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("users")
    .update({ skin: parsed.data })
    .eq("id", me.id);

  if (error) {
    return NextResponse.json({ error: "Could not save avatar" }, { status: 500 });
  }

  return NextResponse.json({ skin: parsed.data });
}
