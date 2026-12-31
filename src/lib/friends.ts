import { prisma } from "@/lib/prisma";

import { APP_CONFIG } from "@/lib/constants";
export const FRIEND_REQUEST_DAILY_LIMIT = APP_CONFIG.friendRequestDailyLimit;

export function makePairKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(":");
}

export async function getAcceptedFriendIds(userId: string): Promise<string[]> {
  const rows = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    select: { requesterId: true, addresseeId: true },
  });
  return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
}

export async function countRequestsLast24h(userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return prisma.friendship.count({
    where: {
      requesterId: userId,
      createdAt: { gte: since },
      status: { in: ["PENDING", "ACCEPTED"] },
    },
  });
}

export async function emitRealtimeEvent(
  targetUserIds: string[],
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const url = process.env.WS_INTERNAL_URL;
  const secret = process.env.WS_INTERNAL_SECRET;
  if (!url || !secret || targetUserIds.length === 0) return;

  try {
    const res = await fetch(`${url}/internal/emit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": secret,
      },
      body: JSON.stringify({ targetUserIds, event, payload }),
    });
    if (!res.ok) {
      console.warn(`emitRealtimeEvent(${event}) failed with status ${res.status}`);
    }
  } catch (err) {
    console.warn(`emitRealtimeEvent(${event}) error:`, err);
  }
}
