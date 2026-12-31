import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { attachSessionCookie, createSession } from "@/lib/session";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be 20 characters or fewer")
    .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export async function POST(req: NextRequest) {
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = Object.values(parsed.error.flatten().fieldErrors)[0]?.[0];
    return NextResponse.json({ error: first ?? "Invalid input" }, { status: 400 });
  }

  const username = parsed.data.username;
  const usernameKey = username.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { usernameKey } });
  if (existing) {
    return NextResponse.json({ error: "That username is already taken" }, { status: 409 });
  }

  const user = await prisma.user.create({
    data: {
      username,
      usernameKey,
      passwordHash: hashPassword(parsed.data.password),
      status: "ONLINE",
      lastSeenAt: new Date(),
    },
    select: { id: true, username: true, avatarUrl: true, status: true },
  });

  const { token, expiresAt } = await createSession(user.id);
  const res = NextResponse.json({ user }, { status: 201 });
  attachSessionCookie(res, token, expiresAt);
  return res;
}
