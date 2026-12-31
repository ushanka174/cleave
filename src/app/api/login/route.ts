import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { attachSessionCookie, createSession } from "@/lib/session";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter your username and password" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { usernameKey: parsed.data.username.toLowerCase() },
  });

  if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { status: "ONLINE", lastSeenAt: new Date() },
    select: { id: true, username: true, avatarUrl: true, status: true },
  });

  const { token, expiresAt } = await createSession(user.id);
  const res = NextResponse.json({ user: updatedUser });
  attachSessionCookie(res, token, expiresAt);
  return res;
}
