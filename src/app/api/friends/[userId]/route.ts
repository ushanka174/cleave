import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { makePairKey } from "@/lib/friends";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const pairKey = makePairKey(me.id, userId);
  const existing = await prisma.friendship.findUnique({ where: { pairKey } });

  if (!existing || existing.status !== "ACCEPTED") {
    return NextResponse.json({ error: "Friendship not found" }, { status: 404 });
  }

  await prisma.friendship.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
