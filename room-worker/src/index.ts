export interface Env {
  GAME_ROOM: DurableObjectNamespace;
}

interface PlayerState {
  id: string;
  username: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  speed: number;
  grounded: boolean;
  skin?: Record<string, unknown>;
  updatedAt: number;
}

const MAX_PLAYERS_PER_ROOM = 24;
const MAX_CHAT_LEN = 200;
const MAX_COORD = 2048;
const MAX_SPEED = 200;

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeSkin(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const serialized = JSON.stringify(raw);
  if (serialized.length > 1024) return undefined;
  return raw as Record<string, unknown>;
}

export class GameRoom {
  private state: DurableObjectState;
  private players = new Map<WebSocket, PlayerState>();
  private lastChat = new Map<WebSocket, number>();
  private lastState = new Map<WebSocket, number>();

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    if (this.players.size >= MAX_PLAYERS_PER_ROOM) {
      return new Response("Room is full", { status: 503 });
    }

    const url = new URL(request.url);
    const id = (url.searchParams.get("userId") ?? crypto.randomUUID()).slice(0, 64);
    const username = (url.searchParams.get("username") ?? "Guest").slice(0, 24);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const player: PlayerState = {
      id,
      username,
      x: 0,
      y: 2,
      z: 0,
      yaw: 0,
      vy: 0,
      speed: 0,
      grounded: true,
      updatedAt: Date.now(),
    };
    this.players.set(server, player);

    server.send(
      JSON.stringify({
        type: "room:snapshot",
        players: Array.from(this.players.values()),
      })
    );
    this.broadcast({ type: "player:join", player }, server);

    server.addEventListener("message", (evt) => {
      if (typeof evt.data !== "string" || evt.data.length > 4096) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }

      const current = this.players.get(server);
      if (!current) return;

      const now = Date.now();
      if (msg.type === "player:state") {
        // Basic server-side throttle (~25Hz max)
        if (now - (this.lastState.get(server) ?? 0) < 35) return;
        this.lastState.set(server, now);

        current.x = clampNum(msg.x, -MAX_COORD, MAX_COORD, current.x);
        current.y = clampNum(msg.y, -256, MAX_COORD, current.y);
        current.z = clampNum(msg.z, -MAX_COORD, MAX_COORD, current.z);
        current.yaw = clampNum(msg.yaw, -Math.PI * 100, Math.PI * 100, current.yaw);
        current.vy = clampNum(msg.vy, -MAX_SPEED, MAX_SPEED, 0);
        current.speed = clampNum(msg.speed, 0, MAX_SPEED, 0);
        current.grounded = msg.grounded !== false;
        const nextSkin = sanitizeSkin(msg.skin);
        if (nextSkin) current.skin = nextSkin;
        current.updatedAt = now;

        this.broadcast(
          {
            type: "player:state",
            id: current.id,
            username: current.username,
            x: current.x,
            y: current.y,
            z: current.z,
            yaw: current.yaw,
            vy: current.vy,
            speed: current.speed,
            grounded: current.grounded,
            skin: current.skin,
          },
          server
        );
      } else if (msg.type === "chat:message" && typeof msg.text === "string") {
        if (now - (this.lastChat.get(server) ?? 0) < 300) return;
        this.lastChat.set(server, now);

        const text = msg.text.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_CHAT_LEN);
        if (!text) return;
        this.broadcast({
          type: "chat:message",
          id: typeof msg.id === "string" ? msg.id.slice(0, 64) : crypto.randomUUID(),
          userId: current.id,
          username: current.username,
          text,
          sentAt: new Date(now).toISOString(),
        });
      }
    });

    const cleanup = () => {
      const p = this.players.get(server);
      this.players.delete(server);
      this.lastChat.delete(server);
      this.lastState.delete(server);
      if (p) {
        this.broadcast({ type: "player:leave", id: p.id });
      }
    };

    server.addEventListener("close", cleanup);
    server.addEventListener("error", cleanup);

    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcast(payload: unknown, exclude?: WebSocket) {
    const encoded = JSON.stringify(payload);
    for (const ws of this.players.keys()) {
      if (ws === exclude) continue;
      try {
        ws.send(encoded);
      } catch {
        this.players.delete(ws);
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,64})$/);
    if (!match) return new Response("Not found", { status: 404 });

    const roomId = match[1];
    const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
    return stub.fetch(request);
  },
};
