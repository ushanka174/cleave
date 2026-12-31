import crypto from "node:crypto";

export interface WsTicketPayload {
  userId: string;
  jti: string;
  exp: number; // unix epoch seconds
}

const DEFAULT_TTL_SECONDS = 60;

export function signWsTicket(
  userId: string,
  secret: string,
  ttlSeconds = DEFAULT_TTL_SECONDS
): { ticket: string; expiresAt: number } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload: WsTicketPayload = {
    userId,
    jti: crypto.randomBytes(16).toString("base64url"),
    exp,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return { ticket: `${body}.${sig}`, expiresAt: exp * 1000 };
}

export function verifyWsTicket(ticket: string, secret: string): WsTicketPayload | null {
  const parts = ticket.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", secret).update(body).digest();
  const actualSig = Buffer.from(sig, "base64url");
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as Partial<WsTicketPayload>;
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.jti !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return { userId: parsed.userId, jti: parsed.jti, exp: parsed.exp };
  } catch {
    return null;
  }
}
