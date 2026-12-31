import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { sceneDataSchema, validateSceneSize } from "@/lib/scene-schema";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";

const createGameSchema = z.object({
  title: z.string().min(1).max(80),
  description: z.string().max(1000).optional(),
  thumbnailUrl: z.string().url().optional(),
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
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.game.findMany({
      where: { isPublished: true },
      orderBy: { updatedAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        updatedAt: true,
        owner: { select: { id: true, username: true, avatarUrl: true } },
        _count: { select: { sessions: { where: { status: { in: ["OPEN", "FULL"] } } } } },
      },
    }),
    prisma.game.count({ where: { isPublished: true } }),
  ]);

  return NextResponse.json({ items, page, limit, total });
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

  const game = await prisma.game.create({
    data: {
      ownerId: me.id,
      title: parsed.data.title,
      description: parsed.data.description ?? "",
      thumbnailUrl: parsed.data.thumbnailUrl ?? "/assets/baseplate-thumb.jpg",
      isPublished: false,
      versions: {
        create: {
          sceneData: initialScene as unknown as Prisma.InputJsonValue,
          label: "manual",
        },
      },
    },
    include: {
      versions: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  return NextResponse.json({ game }, { status: 201 });
}
