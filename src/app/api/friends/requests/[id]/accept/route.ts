import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { emitRealtimeEvent } from "@/lib/friends";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const friendship = await prisma.friendship.findUnique({
    where: { id: id },
    include: {
      requester: { select: { id: true, username: true, avatarUrl: true, status: true } },
    },
  });

  if (!friendship || friendship.status !== "PENDING") {
    return NextResponse.json({ error: "Pending request not found" }, { status: 404 });
  }
  if (friendship.addresseeId !== me.id) {
    return NextResponse.json({ error: "Only the recipient can accept" }, { status: 403 });
  }

  const updated = await prisma.friendship.update({
    where: { id: friendship.id },
    data: { status: "ACCEPTED" },
    select: { id: true, status: true, updatedAt: true },
  });

  const meWithStatus = await prisma.user.findUnique({
    where: { id: me.id },
    select: { id: true, username: true, avatarUrl: true, status: true },
  });

  await emitRealtimeEvent([friendship.requesterId], "friend:accepted", {
    friendshipId: updated.id,
    friend: meWithStatus,
  });

  return NextResponse.json({ friendship: updated, friend: friendship.requester });
}
