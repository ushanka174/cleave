import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

const FALLBACK_SKIN = {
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

// GET /api/users/[username] — public player profile
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username: raw } = await params;
  const username = decodeURIComponent(raw).trim();
  if (!username) {
    return NextResponse.json({ error: "Username required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  // Select user safely (fall back if bio column migration hasn't run yet)
  let userRow: {
    id: string;
    username: string;
    avatar_url?: string | null;
    status?: string | null;
    created_at?: string | null;
    bio?: string | null;
    skin?: Record<string, unknown> | null;
  } | null = null;

  const firstTry = await supabase
    .from("users")
    .select("id, username, avatar_url, status, created_at, skin, bio")
    .ilike("username", username)
    .maybeSingle();

  if (firstTry.error && firstTry.error.message.includes("bio")) {
    const fallback = await supabase
      .from("users")
      .select("id, username, avatar_url, status, created_at, skin")
      .ilike("username", username)
      .maybeSingle();
    if (fallback.data) userRow = { ...fallback.data, bio: "" };
  } else if (firstTry.data) {
    userRow = firstTry.data;
  }

  if (!userRow) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }

  // Read real saved avatar skin from users.skin (same column as /api/skin)
  const avatarSkin =
    userRow.skin && typeof userRow.skin === "object"
      ? { ...FALLBACK_SKIN, ...(userRow.skin as Record<string, string>) }
      : FALLBACK_SKIN;

  // Load published games by this player
  const { data: games } = await supabase
    .from("games")
    .select("id, title, description, thumbnail_url, updated_at, owner_id")
    .eq("owner_id", userRow.id)
    .eq("is_published", true)
    .order("updated_at", { ascending: false })
    .limit(24);

  const publishedGames = (games ?? []).map((g) => ({
    id: g.id,
    title: g.title,
    description: g.description,
    thumbnailUrl: g.thumbnail_url,
    updatedAt: g.updated_at,
    owner: { id: userRow!.id, username: userRow!.username },
    _count: { sessions: 0 },
  }));

  return NextResponse.json({
    profile: {
      id: userRow.id,
      username: userRow.username,
      bio: userRow.bio ?? "",
      status: userRow.status ?? "OFFLINE",
      createdAt: userRow.created_at ?? null,
      avatarSkin,
      publishedGames,
    },
  });
}
