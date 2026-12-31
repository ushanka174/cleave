export interface PresenceMessage {
  event: string;
  payload: Record<string, unknown>;
}

export async function fetchWsTicket(): Promise<string> {
  const res = await fetch("/api/ws-ticket", { method: "POST" });
  if (!res.ok) {
    throw new Error("Could not obtain WebSocket ticket");
  }
  const data = (await res.json()) as { ticket?: string };
  if (!data.ticket) {
    throw new Error("Invalid WebSocket ticket response");
  }
  return data.ticket;
}

export function createPresenceSocket(
  ticket: string,
  onEvent: (msg: PresenceMessage) => void
): WebSocket {
  const base = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4001/ws/presence";
  const ws = new WebSocket(`${base}?ticket=${encodeURIComponent(ticket)}`);
  ws.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data) as PresenceMessage);
    } catch {
      // ignore malformed frames
    }
  };
  return ws;
}
