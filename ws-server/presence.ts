import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { getSupabaseAdmin, type UserStatus } from "./supabase";

const OFFLINE_GRACE_MS = Number(process.env.OFFLINE_GRACE_MS ?? 30_000);
const GAME_WS_BASE_URL = process.env.GAME_WS_BASE_URL ?? "ws://localhost:3000";
const WS_INTERNAL_SECRET = process.env.WS_INTERNAL_SECRET ?? "";
const DEFAULT_MAX_PLAYERS = Number(process.env.DEFAULT_MAX_PLAYERS ?? 24);
const MAX_CHAT_LEN = 200;
const CHAT_COOLDOWN_MS = 350;

const consumedTicketJtis = new Map<string, number>();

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

const userSockets = new Map<string, Set<AuthedSocket>>();
const chatRooms = new Map<string, Set<AuthedSocket>>();
const offlineTimers = new Map<string, NodeJS.Timeout>();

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

async function getAcceptedFriendIds(userId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "ACCEPTED")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

  return (data ?? []).map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id));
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
  const supabase = getSupabaseAdmin();

  if (req.url) {
    const parsed = new URL(req.url, "http://localhost");
    const ticket = parsed.searchParams.get("ticket");
    if (ticket) {
      const verified = verifyAndConsumeTicket(ticket);
      if (!verified) return null;
      const { data: user } = await supabase
        .from("users")
        .select("id, username, status")
        .eq("id", verified.userId)
        .maybeSingle();
      return user;
    }
  }

  const auth = req.headers.authorization;
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  if (!bearer) return null;

  const { data: session } = await supabase
    .from("auth_sessions")
    .select("expires_at, user_id")
    .eq("token", bearer)
    .maybeSingle();

  if (!session || new Date(session.expires_at) < new Date()) return null;

  const { data: user } = await supabase
    .from("users")
    .select("id, username, status")
    .eq("id", session.user_id)
    .maybeSingle();

  return user;
}

async function handleJoinFriend(ws: AuthedSocket, friendUserId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const pairKey = [ws.userId, friendUserId].sort().join(":");

  const { data: friendship } = await supabase
    .from("friendships")
    .select("status")
    .eq("pair_key", pairKey)
    .maybeSingle();

  if (!friendship || friendship.status !== "ACCEPTED") {
    return send(ws, { event: "session:join:error", payload: { error: "Not friends" } });
  }

  const { data: memberships } = await supabase
    .from("session_players")
    .select("session_id, joined_at")
    .eq("user_id", friendUserId)
    .order("joined_at", { ascending: false })
    .limit(5);

  let friendSession: {
    id: string;
    game_id: string;
    status: string;
    max_players: number;
    server_url: string | null;
  } | null = null;

  if (memberships && memberships.length > 0) {
    const { data: activeSessions } = await supabase
      .from("game_sessions")
      .select("id, game_id, status, max_players, server_url")
      .in(
        "id",
        memberships.map((m) => m.session_id)
      )
      .in("status", ["OPEN", "FULL"]);

    const byId = new Map((activeSessions ?? []).map((s) => [s.id, s]));
    for (const m of memberships) {
      const found = byId.get(m.session_id);
      if (found) {
        friendSession = found;
        break;
      }
    }
  }

  if (!friendSession) {
    return send(ws, {
      event: "session:join:error",
      payload: { error: "Friend is not currently in a game" },
    });
  }

  const { data: game } = await supabase
    .from("games")
    .select("id, title, is_published, owner_id")
    .eq("id", friendSession.game_id)
    .maybeSingle();

  if (!game || (!game.is_published && game.owner_id !== ws.userId)) {
    return send(ws, {
      event: "session:join:error",
      payload: { error: "Game is not published" },
    });
  }

  const { count: friendCount } = await supabase
    .from("session_players")
    .select("user_id", { count: "exact", head: true })
    .eq("session_id", friendSession.id);

  let targetSession: {
    id: string;
    game_id: string;
    max_players: number;
    server_url: string | null;
  } | null = (friendCount ?? 0) < friendSession.max_players ? friendSession : null;

  if (!targetSession) {
    const { data: candidates } = await supabase
      .from("game_sessions")
      .select("id, game_id, max_players, server_url")
      .eq("game_id", game.id)
      .eq("status", "OPEN")
      .order("created_at", { ascending: true })
      .limit(10);

    for (const c of candidates ?? []) {
      const { count } = await supabase
        .from("session_players")
        .select("user_id", { count: "exact", head: true })
        .eq("session_id", c.id);
      if ((count ?? 0) < c.max_players) {
        targetSession = c;
        break;
      }
    }
  }

  if (!targetSession) {
    const { data: created, error } = await supabase
      .from("game_sessions")
      .insert({
        id: crypto.randomUUID(),
        game_id: game.id,
        host_user_id: ws.userId,
        status: "OPEN",
        max_players: DEFAULT_MAX_PLAYERS,
        server_url: `${GAME_WS_BASE_URL}/game`,
      })
      .select("id, game_id, max_players, server_url")
      .single();

    if (error || !created) {
      return send(ws, { event: "session:join:error", payload: { error: "Could not create session" } });
    }
    targetSession = created;
  }

  await supabase.from("session_players").upsert(
    {
      session_id: targetSession.id,
      user_id: ws.userId,
      joined_at: new Date().toISOString(),
    },
    { onConflict: "session_id,user_id" }
  );

  const { count: updatedCount } = await supabase
    .from("session_players")
    .select("user_id", { count: "exact", head: true })
    .eq("session_id", targetSession.id);

  if ((updatedCount ?? 0) >= targetSession.max_players) {
    await supabase.from("game_sessions").update({ status: "FULL" }).eq("id", targetSession.id);
  }

  await supabase
    .from("users")
    .update({ status: "IN_GAME", last_seen_at: new Date().toISOString() })
    .eq("id", ws.userId);

  const joinToken = crypto.randomBytes(24).toString("base64url");
  const joinUrl = `${targetSession.server_url ?? `${GAME_WS_BASE_URL}/game`}?sessionId=${targetSession.id}&token=${joinToken}`;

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
      await getSupabaseAdmin()
        .from("users")
        .update({ status: nextStatus, last_seen_at: new Date().toISOString() })
        .eq("id", user.id);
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
          const supabase = getSupabaseAdmin();
          await supabase
            .from("session_players")
            .delete()
            .eq("session_id", leftSessionId)
            .eq("user_id", ws.userId);

          const { count: remaining } = await supabase
            .from("session_players")
            .select("user_id", { count: "exact", head: true })
            .eq("session_id", leftSessionId);

          if ((remaining ?? 0) === 0) {
            await supabase
              .from("game_sessions")
              .update({ status: "CLOSED", updated_at: new Date().toISOString() })
              .eq("id", leftSessionId)
              .in("status", ["OPEN", "FULL"]);
          } else {
            await supabase
              .from("game_sessions")
              .update({ status: "OPEN", updated_at: new Date().toISOString() })
              .eq("id", leftSessionId)
              .eq("status", "FULL");
          }

          await supabase
            .from("users")
            .update({ status: "ONLINE", last_seen_at: new Date().toISOString() })
            .eq("id", ws.userId);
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

        const supabase = getSupabaseAdmin();
        await supabase.from("session_players").delete().eq("user_id", user.id);
        await supabase
          .from("users")
          .update({ status: "OFFLINE", last_seen_at: new Date().toISOString() })
          .eq("id", user.id);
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
