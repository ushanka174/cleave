"use client";

import type { RemotePlayerState } from "@/engine/runtime";

export interface RoomChatMessage {
  id: string;
  userId: string;
  username: string;
  text: string;
  sentAt: string;
}

type Listener = (msg: Record<string, unknown>) => void;
type StatusListener = (connected: boolean) => void;

export function getRoomWsBaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_ROOM_WS_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

class RoomClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<StatusListener>();
  private closedByCaller = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private retryMs = 500;
  private refCount = 0;

  constructor(
    private readonly baseUrl: string,
    private readonly gameId: string,
    private readonly userId: string,
    private readonly username: string
  ) {}

  retain() {
    this.refCount++;
    if (!this.ws && !this.reconnectTimer) {
      this.closedByCaller = false;
      this.connect();
    }
  }

  release() {
    this.refCount = Math.max(0, this.refCount - 1);
    if (this.refCount === 0) {
      this.closedByCaller = true;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.ws?.close();
      this.ws = null;
      this.notifyStatus(false);
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.isConnected());
    return () => this.statusListeners.delete(fn);
  }

  sendState(state: RemotePlayerState) {
    if (!this.isConnected()) return;
    this.ws?.send(JSON.stringify({ type: "player:state", ...state }));
  }

  sendChat(msg: RoomChatMessage): boolean {
    if (!this.isConnected()) return false;
    this.ws?.send(JSON.stringify({ type: "chat:message", id: msg.id, text: msg.text }));
    return true;
  }

  private notifyStatus(connected: boolean) {
    for (const fn of this.statusListeners) fn(connected);
  }

  private connect() {
    const qs = new URLSearchParams({ userId: this.userId, username: this.username });
    const ws = new WebSocket(`${this.baseUrl}/room/${encodeURIComponent(this.gameId)}?${qs}`);
    this.ws = ws;

    ws.addEventListener("open", () => {
      this.retryMs = 500;
      this.notifyStatus(true);
    });

    ws.addEventListener("message", (evt) => {
      if (typeof evt.data !== "string") return;
      try {
        const parsed = JSON.parse(evt.data) as Record<string, unknown>;
        for (const fn of this.listeners) fn(parsed);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.addEventListener("close", () => {
      this.ws = null;
      this.notifyStatus(false);
      if (!this.closedByCaller && this.refCount > 0) {
        const delay = this.retryMs;
        this.retryMs = Math.min(10_000, this.retryMs * 2);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, delay);
      }
    });
  }
}

const clients = new Map<string, RoomClient>();

export function acquireRoomClient(gameId: string, userId: string, username: string): RoomClient | null {
  const baseUrl = getRoomWsBaseUrl();
  if (!baseUrl) return null;
  const key = `${gameId}:${userId}`;
  let client = clients.get(key);
  if (!client) {
    client = new RoomClient(baseUrl, gameId, userId, username);
    clients.set(key, client);
  }
  client.retain();
  return client;
}

export function releaseRoomClient(gameId: string, userId: string) {
  const key = `${gameId}:${userId}`;
  const client = clients.get(key);
  if (!client) return;
  client.release();
}
