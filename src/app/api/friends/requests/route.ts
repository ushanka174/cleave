import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [incoming, outgoing] = await Promise.all([
    prisma.friendship.findMany({
      where: { addresseeId: me.id, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: {
        requester: { select: { id: true, username: true, avatarUrl: true } },
      },
    }),
    prisma.friendship.findMany({
      where: { requesterId: me.id, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: {
        addressee: { select: { id: true, username: true, avatarUrl: true } },
      },
    }),
  ]);

  return NextResponse.json({
    incoming: incoming.map((r) => ({ id: r.id, user: r.requester, createdAt: r.createdAt })),
    outgoing: outgoing.map((r) => ({ id: r.id, user: r.addressee, createdAt: r.createdAt })),
  });
}
