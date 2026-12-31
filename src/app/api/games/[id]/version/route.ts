import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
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

  const game = await prisma.game.findUnique({ where: { id: id } });
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  if (game.ownerId !== me.id) {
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

  const version = await prisma.gameVersion.create({
    data: {
      gameId: game.id,
      sceneData: parsed.data.sceneData as unknown as Prisma.InputJsonValue,
      label: parsed.data.label ?? "manual",
    },
    select: { id: true, gameId: true, label: true, createdAt: true },
  });

  await prisma.game.update({
    where: { id: game.id },
    data: { updatedAt: new Date() },
  });

  return NextResponse.json({ version, bytes: sizeCheck.bytes }, { status: 201 });
}
