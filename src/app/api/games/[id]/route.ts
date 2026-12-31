import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

// GET /api/games/:id — load game + latest version sceneData
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  const game = await prisma.game.findUnique({
    where: { id: id },
    include: {
      owner: { select: { id: true, username: true, avatarUrl: true } },
      currentVersion: true,
      versions: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const isOwner = me?.id === game.ownerId;
  if (!game.isPublished && !isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Owners load latest draft version in Studio; players get the live published version
  const activeVersion = isOwner ? game.versions[0] ?? game.currentVersion : game.currentVersion;

  return NextResponse.json({
    game: {
      id: game.id,
      ownerId: game.ownerId,
      owner: game.owner,
      title: game.title,
      description: game.description,
      thumbnailUrl: game.thumbnailUrl,
      isPublished: game.isPublished,
      currentVersionId: game.currentVersionId,
      updatedAt: game.updatedAt,
    },
    version: activeVersion,
  });
}
