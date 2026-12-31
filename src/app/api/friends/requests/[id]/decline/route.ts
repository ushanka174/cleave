import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const me = await getAuthUser(req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const friendship = await prisma.friendship.findUnique({ where: { id: id } });
  if (!friendship || friendship.status !== "PENDING") {
    return NextResponse.json({ error: "Pending request not found" }, { status: 404 });
  }
  if (friendship.addresseeId !== me.id && friendship.requesterId !== me.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.friendship.delete({ where: { id: friendship.id } });
  return NextResponse.json({ ok: true });
}
