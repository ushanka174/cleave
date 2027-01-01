import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { genId, getSupabaseAdmin } from "@/lib/supabase";
import { getAuthUser } from "@/lib/auth";
import { sceneDataSchema, validateSceneSize } from "@/lib/scene-schema";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";

const safeThumbnailSchema = z
  .string()
  .max(512)
  .refine(
    (val) =>
      val.startsWith("/assets/") ||
      (() => {
        try {
          return new URL(val).protocol === "https:";
        } catch {
          return false;
        }
      })(),
    "thumbnailUrl must be an https:// URL or /assets/ path"
  );

const createGameSchema = z.object({
  title: z.string().min(1).max(80),
  description: z.string().max(1000).optional(),
  thumbnailUrl: safeThumbnailSchema.optional(),
  sceneData: sceneDataSchema.optional(),
});

// GET /api/games — discovery feed (published games, paginated)
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const pageParam = sp.get("page");
  const limitParam = sp.get("limit");
  const rawPage = pageParam ? Number(pageParam) : NaN;
  const rawLimit = limitParam ? Number(limitParam) : NaN;
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const supabase = getSupabaseAdmin();
  const { data: games, count, error } = await supabase
    .from("games")
    .select("id, title, description, thumbnail_url, updated_at, owner_id", { count: "exact" })
    .eq("is_published", true)
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    return NextResponse.json({ error: "Failed to load games" }, { status: 500 });
  }

  const rows = games ?? [];
  const ownerIds = [...new Set(rows.map((g) => g.owner_id))];
  const gameIds = rows.map((g) => g.id);

  const [ownersRes, sessionsRes] = await Promise.all([
    ownerIds.length > 0
      ? supabase.from("users").select("id, username, avatar_url").in("id", ownerIds)
      : Promise.resolve({ data: [] as Array<{ id: string; username: string; avatar_url: string | null }> }),
    gameIds.length > 0
      ? supabase.from("game_sessions").select("game_id").in("game_id", gameIds).in("status", ["OPEN", "FULL"])
      : Promise.resolve({ data: [] as Array<{ game_id: string }> }),
  ]);

  const ownerMap = new Map((ownersRes.data ?? []).map((u) => [u.id, u]));
  const sessionCounts = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    sessionCounts.set(s.game_id, (sessionCounts.get(s.game_id) ?? 0) + 1);
  }

  const items = rows.map((g) => {
    const owner = ownerMap.get(g.owner_id);
    return {
      id: g.id,
      title: g.title,
      description: g.description,
      thumbnailUrl: g.thumbnail_url,
      updatedAt: g.updated_at,
      owner: owner
        ? { id: owner.id, username: owner.username, avatarUrl: owner.avatar_url ?? null }
        : { id: g.owner_id, username: "Unknown", avatarUrl: null },
      _count: { sessions: sessionCounts.get(g.id) ?? 0 },
    };
  });

  return NextResponse.json({ items, page, limit, total: count ?? 0 });
}

// POST /api/games — create draft game with initial version
export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createGameSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const initialScene = parsed.data.sceneData ?? DEFAULT_BASEPLATE_SCENE;
  const sizeCheck = validateSceneSize(initialScene);
  if (!sizeCheck.ok) {
    return NextResponse.json({ error: sizeCheck.error }, { status: 413 });
  }

  const supabase = getSupabaseAdmin();
  const gameId = genId();
  const versionId = genId();
  const now = new Date().toISOString();

  const { error: gameErr } = await supabase.from("games").insert({
    id: gameId,
    owner_id: me.id,
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    thumbnail_url: parsed.data.thumbnailUrl ?? "/assets/baseplate-thumb.jpg",
    is_published: false,
    updated_at: now,
  });

  if (gameErr) {
    return NextResponse.json({ error: "Failed to create game" }, { status: 500 });
  }

  const { data: version, error: verErr } = await supabase
    .from("game_versions")
    .insert({
      id: versionId,
      game_id: gameId,
      scene_data: initialScene,
      label: "manual",
    })
    .select("id, game_id, scene_data, label, created_at")
    .single();

  if (verErr) {
    await supabase.from("games").delete().eq("id", gameId);
    return NextResponse.json({ error: "Failed to create initial version" }, { status: 500 });
  }

  return NextResponse.json(
    {
      game: {
        id: gameId,
        ownerId: me.id,
        title: parsed.data.title,
        description: parsed.data.description ?? "",
        thumbnailUrl: parsed.data.thumbnailUrl ?? "/assets/baseplate-thumb.jpg",
        isPublished: false,
        currentVersionId: null,
        updatedAt: now,
        versions: [
          {
            id: version.id,
            gameId: version.game_id,
            sceneData: version.scene_data,
            label: version.label,
            createdAt: version.created_at,
          },
        ],
      },
    },
    { status: 201 }
  );
}
