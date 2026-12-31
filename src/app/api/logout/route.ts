import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, clearSessionCookie } from "@/lib/session";

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get(SESSION_COOKIE)?.value;

  if (token) {
    const session = await prisma.authSession.findUnique({
      where: { token },
      select: { userId: true },
    });
    await prisma.authSession.deleteMany({ where: { token } });
    if (session) {
      await prisma.user.update({
        where: { id: session.userId },
        data: { status: "OFFLINE", lastSeenAt: new Date() },
      });
    }
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
