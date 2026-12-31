import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { PrismaClient, UserStatus } from "@prisma/client";

const OFFLINE_GRACE_MS = Number(process.env.OFFLINE_GRACE_MS ?? 30_000);
const GAME_WS_BASE_URL = process.env.GAME_WS_BASE_URL ?? "ws://localhost:3000";
const WS_INTERNAL_SECRET = process.env.WS_INTERNAL_SECRET ?? "";
const consumedTicketJtis = new Map<string, number>();

function verifyAndConsumeTicket(ticket: string): { userId: string } | null {
  if (!WS_INTERNAL_SECRET) return null;
  const parts = ticket.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", WS_INTERNAL_SECRET).update(body).digest();
  const actualSig = Buffer.from(sig, "base64url");
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      userId?: unknown;
      jti?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.jti !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) return null;

    // Prune expired entries opportunistically
    for (const [jti, exp] of consumedTicketJtis) {
      if (exp <= nowSec) consumedTicketJtis.delete(jti);
    }

    if (consumedTicketJtis.has(parsed.jti)) return null;
    consumedTicketJtis.set(parsed.jti, parsed.exp);
    return { userId: parsed.userId };
  } catch {
    return null;
  }
}

interface AuthedSocket extends WebSocket {
  userId: string;
  username: string;
  isAlive: boolean;
  chatGameId: string | null;
  lastChatAt: number;
}

interface OutboundMessage {
  event: string;
  payload: Record<string, unknown>;
}

const prisma = new PrismaClient();
const userSockets = new Map<string, Set<AuthedSocket>>();
const chatRooms = new Map<string, Set<AuthedSocket>>();
const offlineTimers = new Map<string, NodeJS.Timeout>();

const MAX_CHAT_LEN = 200;
const CHAT_COOLDOWN_MS = 350;

function leaveChatRoom(ws: AuthedSocket) {
  if (!ws.chatGameId) return;
  const room = chatRooms.get(ws.chatGameId);
  if (room) {
    room.delete(ws);
    if (room.size === 0) chatRooms.delete(ws.chatGameId);
  }
  ws.chatGameId = null;
}

function joinChatRoom(ws: AuthedSocket, gameId: string) {
  if (ws.chatGameId === gameId) return;
  leaveChatRoom(ws);
  let room = chatRooms.get(gameId);
  if (!room) {
    room = new Set();
    chatRooms.set(gameId, room);
  }
  room.add(ws);
  ws.chatGameId = gameId;
}

function broadcastToRoom(gameId: string, msg: OutboundMessage) {
  const room = chatRooms.get(gameId);
  if (!room) return;
  for (const sock of room) {
    send(sock, msg);
  }
}

function send(ws: WebSocket, msg: OutboundMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

export function emitToUsers(targetUserIds: string[], msg: OutboundMessage) {
  for (const uid of targetUserIds) {
    const sockets = userSockets.get(uid);
    if (!sockets) continue;
    for (const sock of sockets) {
      send(sock, msg);
    }
  }
}

async function getAcceptedFriendIds(userId: string): Promise<string[]> {
  const rows = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    select: { requesterId: true, addresseeId: true },
  });
  return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
}

async function broadcastPresenceToFriends(
  userId: string,
  status: UserStatus,
  currentGame: { id: string; title: string; sessionId: string } | null = null
) {
  const friendIds = await getAcceptedFriendIds(userId);
  if (friendIds.length === 0) return;

  emitToUsers(friendIds, {
    event: "presence:update",
    payload: {
      userId,
      status,
      currentGame,
      updatedAt: new Date().toISOString(),
    },
  });
}

async function resolveToken(req: http.IncomingMessage) {
  if (req.url) {
    const parsed = new URL(req.url, "http://localhost");
    const ticket = parsed.searchParams.get("ticket");
    if (ticket) {
      const verified = verifyAndConsumeTicket(ticket);
      if (!verified) return null;
      return prisma.user.findUnique({
        where: { id: verified.userId },
        select: { id: true, username: true, status: true },
      });
    }
  }

  const auth = req.headers.authorization;
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  if (!bearer) return null;

  const session = await prisma.authSession.findUnique({
    where: { token: bearer },
    include: { user: { select: { id: true, username: true, status: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}

async function handleJoinFriend(ws: AuthedSocket, friendUserId: string): Promise<void> {
  const pairKey = [ws.userId, friendUserId].sort().join(":");
  const friendship = await prisma.friendship.findUnique({ where: { pairKey } });
  if (!friendship || friendship.status !== "ACCEPTED") {
    return send(ws, { event: "session:join:error", payload: { error: "Not friends" } });
  }

  const friendMembership = await prisma.sessionPlayer.findFirst({
    where: {
      userId: friendUserId,
      session: { status: { in: ["OPEN", "FULL"] } },
    },
    orderBy: { joinedAt: "desc" },
    include: {
      session: {
        include: {
          game: { select: { id: true, title: true, isPublished: true, ownerId: true } },
          _count: { select: { players: true } },
        },
      },
    },
  });

  if (!friendMembership) {
    return send(ws, {
      event: "session:join:error",
      payload: { error: "Friend is not currently in a game" },
    });
  }

  const friendSession = friendMembership.session;
  const game = friendSession.game;

  if (!game.isPublished && game.ownerId !== ws.userId) {
    return send(ws, {
      event: "session:join:error",
      payload: { error: "Game is not published" },
    });
  }

  let targetSession =
    friendSession._count.players < friendSession.maxPlayers ? friendSession : null;

  if (!targetSession) {
    const candidates = await prisma.gameSession.findMany({
      where: { gameId: game.id, status: "OPEN" },
      include: { _count: { select: { players: true } } },
      orderBy: { createdAt: "asc" },
      take: 10,
    });
    targetSession = candidates.find((c) => c._count.players < c.maxPlayers) ?? null;
  }

  if (!targetSession) {
    targetSession = await prisma.gameSession.create({
      data: {
        gameId: game.id,
        hostUserId: ws.userId,
        status: "OPEN",
        maxPlayers: Number(process.env.DEFAULT_MAX_PLAYERS ?? 24),
        serverUrl: `${GAME_WS_BASE_URL}/game`,
      },
      include: { _count: { select: { players: true } } },
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.sessionPlayer.upsert({
      where: { sessionId_userId: { sessionId: targetSession.id, userId: ws.userId } },
      create: { sessionId: targetSession.id, userId: ws.userId },
      update: { joinedAt: new Date() },
    });
    const playerCount = await tx.sessionPlayer.count({
      where: { sessionId: targetSession.id },
    });
    if (playerCount >= targetSession.maxPlayers) {
      await tx.gameSession.update({
        where: { id: targetSession.id },
        data: { status: "FULL" },
      });
    }
    await tx.user.update({
      where: { id: ws.userId },
      data: { status: "IN_GAME", lastSeenAt: new Date() },
    });
  });

  const joinToken = crypto.randomBytes(24).toString("base64url");
  const joinUrl = `${targetSession.serverUrl ?? `${GAME_WS_BASE_URL}/game`}?sessionId=${targetSession.id}&token=${joinToken}`;

  send(ws, {
    event: "session:join",
    payload: {
      sessionId: targetSession.id,
      gameId: game.id,
      gameTitle: game.title,
      joinToken,
      joinUrl,
    },
  });

  await broadcastPresenceToFriends(ws.userId, "IN_GAME", {
    id: game.id,
    title: game.title,
    sessionId: targetSession.id,
  });
}

export function attachPresenceServer(server: http.Server) {
  const wss = new WebSocketServer({ server, path: "/ws/presence" });

  wss.on("connection", async (rawWs, req) => {
    let closedEarly = false;
    const onEarlyClose = () => {
      closedEarly = true;
    };
    rawWs.once("close", onEarlyClose);

    const user = await resolveToken(req);
    rawWs.off("close", onEarlyClose);

    if (closedEarly || rawWs.readyState !== WebSocket.OPEN) {
      return;
    }
    if (!user) {
      rawWs.close(4001, "Unauthorized");
      return;
    }

    const ws = rawWs as AuthedSocket;
    ws.userId = user.id;
    ws.username = user.username;
    ws.isAlive = true;
    ws.chatGameId = null;
    ws.lastChatAt = 0;

    const pendingTimer = offlineTimers.get(user.id);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      offlineTimers.delete(user.id);
    }

    const existingSet = userSockets.get(user.id);
    const isFirstSocket = !existingSet || existingSet.size === 0;
    if (!existingSet) {
      userSockets.set(user.id, new Set([ws]));
    } else {
      existingSet.add(ws);
    }

    if (isFirstSocket) {
      const nextStatus: UserStatus = user.status === "IN_GAME" ? "IN_GAME" : "ONLINE";
      await prisma.user.update({
        where: { id: user.id },
        data: { status: nextStatus, lastSeenAt: new Date() },
      });
      await broadcastPresenceToFriends(user.id, nextStatus);
    }

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          event?: string;
          payload?: Record<string, unknown>;
        };

        if (msg.event === "session:join" && typeof msg.payload?.friendUserId === "string") {
          await handleJoinFriend(ws, msg.payload.friendUserId);
        } else if (msg.event === "session:leave" && typeof msg.payload?.sessionId === "string") {
          const leftSessionId = msg.payload.sessionId;
          await prisma.$transaction(async (tx) => {
            await tx.sessionPlayer.deleteMany({
              where: { sessionId: leftSessionId, userId: ws.userId },
            });
            const remaining = await tx.sessionPlayer.count({
              where: { sessionId: leftSessionId },
            });
            if (remaining === 0) {
              await tx.gameSession.updateMany({
                where: { id: leftSessionId, status: { in: ["OPEN", "FULL"] } },
                data: { status: "CLOSED" },
              });
            } else {
              await tx.gameSession.updateMany({
                where: { id: leftSessionId, status: "FULL" },
                data: { status: "OPEN" },
              });
            }
            await tx.user.update({
              where: { id: ws.userId },
              data: { status: "ONLINE", lastSeenAt: new Date() },
            });
          });
          await broadcastPresenceToFriends(ws.userId, "ONLINE", null);
        } else if (msg.event === "chat:join" && typeof msg.payload?.gameId === "string") {
          const gameId = msg.payload.gameId.trim();
          if (gameId.length > 0 && gameId.length <= 128) {
            joinChatRoom(ws, gameId);
          }
        } else if (msg.event === "chat:leave") {
          leaveChatRoom(ws);
        } else if (msg.event === "chat:send" && typeof msg.payload?.text === "string") {
          const gameId =
            typeof msg.payload.gameId === "string" && msg.payload.gameId.trim()
              ? msg.payload.gameId.trim()
              : ws.chatGameId;
          const text = msg.payload.text.trim();
          const now = Date.now();
          if (
            gameId &&
            text.length > 0 &&
            text.length <= MAX_CHAT_LEN &&
            now - ws.lastChatAt >= CHAT_COOLDOWN_MS
          ) {
            ws.lastChatAt = now;
            if (ws.chatGameId !== gameId) joinChatRoom(ws, gameId);
            broadcastToRoom(gameId, {
              event: "chat:message",
              payload: {
                id: crypto.randomUUID(),
                gameId,
                userId: ws.userId,
                username: ws.username,
                text,
                sentAt: new Date(now).toISOString(),
              },
            });
          }
        }
      } catch {
        send(ws, { event: "error", payload: { error: "Invalid message" } });
      }
    });

    ws.on("close", () => {
      leaveChatRoom(ws);
      const set = userSockets.get(user.id);
      if (!set) return;
      set.delete(ws);

      if (set.size > 0) return;
      userSockets.delete(user.id);

      const timer = setTimeout(async () => {
        offlineTimers.delete(user.id);
        if (userSockets.has(user.id)) return;

        await prisma.$transaction([
          prisma.sessionPlayer.deleteMany({ where: { userId: user.id } }),
          prisma.user.update({
            where: { id: user.id },
            data: { status: "OFFLINE", lastSeenAt: new Date() },
          }),
        ]);
        await broadcastPresenceToFriends(user.id, "OFFLINE", null);
      }, OFFLINE_GRACE_MS);

      offlineTimers.set(user.id, timer);
    });
  });

  const interval = setInterval(() => {
    for (const client of wss.clients) {
      const s = client as AuthedSocket;
      if (!s.isAlive) {
        s.terminate();
        continue;
      }
      s.isAlive = false;
      s.ping();
    }
  }, 25_000);
  wss.on("close", () => clearInterval(interval));

  return wss;
}
