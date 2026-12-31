import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const friendSelect = {
    id: true,
    username: true,
    avatarUrl: true,
    status: true,
    lastSeenAt: true,
    sessionPlayers: {
      orderBy: { joinedAt: "desc" as const },
      take: 1,
      include: {
        session: {
          select: {
            id: true,
            status: true,
            game: { select: { id: true, title: true, thumbnailUrl: true } },
          },
        },
      },
    },
  };

  const rows = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: me.id }, { addresseeId: me.id }],
    },
    include: {
      requester: { select: friendSelect },
      addressee: { select: friendSelect },
    },
  });

  const friends = rows.map((row) => {
    const f = row.requesterId === me.id ? row.addressee : row.requester;
    const active = f.sessionPlayers[0]?.session;
    const currentGame =
      f.status === "IN_GAME" && active && active.status !== "CLOSED"
        ? { sessionId: active.id, ...active.game }
        : null;

    return {
      id: f.id,
      username: f.username,
      avatarUrl: f.avatarUrl,
      status: f.status,
      lastSeenAt: f.lastSeenAt,
      currentGame,
    };
  });

  return NextResponse.json({ friends });
}
