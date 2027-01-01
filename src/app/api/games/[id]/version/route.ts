import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { sceneDataSchema, validateSceneSize } from "@/lib/scene-schema";

const bodySchema = z.object({
  sceneData: sceneDataSchema,
  label: z.enum(["autosave", "manual", "publish"]).optional(),
});

// PUT /api/games/:id/version — save new version (autosave + manual save)
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: game } = await supabase
    .from("games")
    .select("id, owner_id, current_version_id")
    .eq("id", id)
    .maybeSingle();

  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  if (game.owner_id !== me.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const sizeCheck = validateSceneSize(parsed.data.sceneData);
  if (!sizeCheck.ok) {
    return NextResponse.json({ error: sizeCheck.error }, { status: 413 });
  }

  const { data: version, error } = await supabase
    .from("game_versions")
    .insert({
      id: genId(),
      game_id: game.id,
      scene_data: parsed.data.sceneData,
      label: parsed.data.label ?? "manual",
    })
    .select("id, game_id, label, created_at")
    .single();

  if (error || !version) {
    return NextResponse.json({ error: "Failed to save version" }, { status: 500 });
  }

  const MAX_AUTOSAVES_PER_GAME = 10;
  if (parsed.data.label === "autosave") {
    const { data: oldAutosaves } = await supabase
      .from("game_versions")
      .select("id")
      .eq("game_id", game.id)
      .eq("label", "autosave")
      .order("created_at", { ascending: false })
      .range(MAX_AUTOSAVES_PER_GAME, MAX_AUTOSAVES_PER_GAME + 50);

    const idsToDelete = (oldAutosaves ?? []).map((r) => r.id);
    if (idsToDelete.length > 0) {
      await supabase
        .from("game_versions")
        .delete()
        .in("id", idsToDelete)
        .neq("id", game.current_version_id ?? "");
    }
  }

  await supabase
    .from("games")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", game.id);

  return NextResponse.json(
    {
      version: {
        id: version.id,
        gameId: version.game_id,
        label: version.label,
        createdAt: version.created_at,
      },
      bytes: sizeCheck.bytes,
    },
    { status: 201 }
  );
}
