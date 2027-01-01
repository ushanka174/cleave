import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";

// GET /api/games/:id — load game + latest version sceneData
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  const supabase = getSupabaseAdmin();

  const { data: game } = await supabase
    .from("games")
    .select("id, owner_id, title, description, thumbnail_url, is_published, current_version_id, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const isOwner = me?.id === game.owner_id;
  if (!game.is_published && !isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [ownerRes, latestRes, currentRes] = await Promise.all([
    supabase.from("users").select("id, username, avatar_url").eq("id", game.owner_id).maybeSingle(),
    isOwner
      ? supabase
          .from("game_versions")
          .select("id, game_id, scene_data, label, created_at")
          .eq("game_id", game.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    game.current_version_id
      ? supabase
          .from("game_versions")
          .select("id, game_id, scene_data, label, created_at")
          .eq("id", game.current_version_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const rawVersion = isOwner ? latestRes.data ?? currentRes.data : currentRes.data;
  const activeVersion = rawVersion
    ? {
        id: rawVersion.id,
        gameId: rawVersion.game_id,
        sceneData: rawVersion.scene_data,
        label: rawVersion.label,
        createdAt: rawVersion.created_at,
      }
    : null;

  return NextResponse.json({
    game: {
      id: game.id,
      ownerId: game.owner_id,
      owner: ownerRes.data
        ? {
            id: ownerRes.data.id,
            username: ownerRes.data.username,
            avatarUrl: ownerRes.data.avatar_url ?? null,
          }
        : { id: game.owner_id, username: "Unknown", avatarUrl: null },
      title: game.title,
      description: game.description,
      thumbnailUrl: game.thumbnail_url,
      isPublished: game.is_published,
      currentVersionId: game.current_version_id,
      updatedAt: game.updated_at,
    },
    version: activeVersion,
  });
}

// DELETE /api/games/:id — owner-only delete (cascades versions & sessions)
export async function DELETE(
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

  const { error } = await supabase.from("games").delete().eq("id", game.id);
  if (error) {
    return NextResponse.json({ error: "Failed to delete game" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
