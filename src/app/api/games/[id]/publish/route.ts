import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

// POST /api/games/:id/publish — flip is_published, promote latest version to live
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: game } = await supabase
    .from("games")
    .select("id, owner_id")
    .eq("id", id)
    .maybeSingle();

  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  if (game.owner_id !== me.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: latest } = await supabase
    .from("game_versions")
    .select("id")
    .eq("game_id", game.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latest) {
    return NextResponse.json({ error: "No saved version to publish" }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("games")
    .update({
      is_published: true,
      current_version_id: latest.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", game.id)
    .select("id, is_published, current_version_id, updated_at")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: "Failed to publish game" }, { status: 500 });
  }

  return NextResponse.json({
    game: {
      id: updated.id,
      isPublished: updated.is_published,
      currentVersionId: updated.current_version_id,
      updatedAt: updated.updated_at,
    },
  });
}
