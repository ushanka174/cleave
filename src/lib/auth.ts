import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export interface AuthUser {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : req.cookies.get("session")?.value;

  if (!token) return null;

  const session = await prisma.authSession.findUnique({
    where: { token },
    include: {
      user: { select: { id: true, username: true, avatarUrl: true } },
    },
  });

  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}
