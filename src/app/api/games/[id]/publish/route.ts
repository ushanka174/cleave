import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

// POST /api/games/:id/publish — flip isPublished, promote latest version to live
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const game = await prisma.game.findUnique({
    where: { id: id },
    include: { versions: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  if (game.ownerId !== me.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const latest = game.versions[0];
  if (!latest) {
    return NextResponse.json({ error: "No saved version to publish" }, { status: 400 });
  }

  const updated = await prisma.game.update({
    where: { id: game.id },
    data: {
      isPublished: true,
      currentVersionId: latest.id,
    },
    select: { id: true, isPublished: true, currentVersionId: true, updatedAt: true },
  });

  return NextResponse.json({ game: updated });
}
