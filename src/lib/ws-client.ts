export interface PresenceMessage {
  event: string;
  payload: Record<string, unknown>;
}

export function createPresenceSocket(
  token: string,
  onEvent: (msg: PresenceMessage) => void
): WebSocket {
  const base = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4001/ws/presence";
  const ws = new WebSocket(`${base}?token=${encodeURIComponent(token)}`);
  ws.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data) as PresenceMessage);
    } catch {
      // ignore malformed frames
    }
  };
  return ws;
}
