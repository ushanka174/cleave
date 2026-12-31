import http from "node:http";
import { attachPresenceServer, emitToUsers } from "./presence";

const PORT = Number(process.env.PORT ?? process.env.WS_PORT ?? 4001);
const INTERNAL_SECRET = process.env.WS_INTERNAL_SECRET ?? "";

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.url === "/internal/emit" && req.method === "POST") {
    if (!INTERNAL_SECRET || req.headers["x-internal-secret"] !== INTERNAL_SECRET) {
      res.writeHead(401);
      res.end("Unauthorized");
      return;
    }

    const MAX_BODY_BYTES = 64 * 1024;
    let body = "";
    let bodyBytes = 0;
    let aborted = false;
    req.on("data", (chunk: Buffer | string) => {
      if (aborted) return;
      bodyBytes += typeof chunk === "string" ? Buffer.byteLength(chunk) : chunk.length;
      if (bodyBytes > MAX_BODY_BYTES) {
        aborted = true;
        res.writeHead(413);
        res.end("Payload Too Large");
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on("end", () => {
      if (aborted) return;
      try {
        const { targetUserIds, event, payload } = JSON.parse(body) as {
          targetUserIds: string[];
          event: string;
          payload: Record<string, unknown>;
        };
        emitToUsers(targetUserIds, { event, payload });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400);
        res.end("Bad Request");
      }
    });
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
});

attachPresenceServer(server);

server.listen(PORT, () => {
  console.log(`Presence WebSocket server listening on :${PORT} (/ws/presence)`);
});
