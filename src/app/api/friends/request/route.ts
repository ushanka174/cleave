import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import {
  FRIEND_REQUEST_DAILY_LIMIT,
  countRequestsLast24h,
  emitRealtimeEvent,
  makePairKey,
} from "@/lib/friends";

const bodySchema = z
  .object({
    targetUserId: z.string().min(1).optional(),
    username: z.string().min(1).max(32).optional(),
  })
  .refine((d) => Boolean(d.targetUserId || d.username), {
    message: "Provide targetUserId or username",
  });

export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const target = parsed.data.targetUserId
    ? await prisma.user.findUnique({
        where: { id: parsed.data.targetUserId },
        select: { id: true, username: true, avatarUrl: true },
      })
    : await prisma.user.findUnique({
        where: { usernameKey: parsed.data.username!.trim().toLowerCase() },
        select: { id: true, username: true, avatarUrl: true },
      });

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.id === me.id) {
    return NextResponse.json(
      { error: "Cannot send a friend request to yourself" },
      { status: 400 }
    );
  }

  const sentToday = await countRequestsLast24h(me.id);
  if (sentToday >= FRIEND_REQUEST_DAILY_LIMIT) {
    return NextResponse.json(
      { error: `Daily friend request limit (${FRIEND_REQUEST_DAILY_LIMIT}) reached` },
      { status: 429 }
    );
  }

  const pairKey = makePairKey(me.id, target.id);
  const existing = await prisma.friendship.findUnique({ where: { pairKey } });

  if (existing) {
    if (existing.status === "ACCEPTED") {
      return NextResponse.json({ error: "Already friends" }, { status: 409 });
    }
    if (existing.status === "PENDING") {
      return NextResponse.json({ error: "Friend request already pending" }, { status: 409 });
    }
    if (existing.status === "BLOCKED") {
      return NextResponse.json({ error: "Unable to send friend request" }, { status: 403 });
    }
  }

  let request;
  try {
    request = await prisma.friendship.create({
      data: {
        requesterId: me.id,
        addresseeId: target.id,
        pairKey,
        status: "PENDING",
      },
      select: { id: true, status: true, createdAt: true, addresseeId: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "Friend request already exists" }, { status: 409 });
    }
    throw err;
  }

  await emitRealtimeEvent([target.id], "friend:request", {
    requestId: request.id,
    from: { id: me.id, username: me.username, avatarUrl: me.avatarUrl },
    createdAt: request.createdAt.toISOString(),
  });

  return NextResponse.json({ request }, { status: 201 });
}
