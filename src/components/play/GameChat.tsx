"use client";

import { useEffect, useRef, useState } from "react";
import { createPresenceSocket, fetchWsTicket } from "@/lib/ws-client";

interface ChatMessage {
  id: string;
  userId: string;
  username: string;
  text: string;
  sentAt: string;
}

const MAX_MESSAGES = 50;
const MAX_LEN = 200;

export function GameChat({ gameId }: { gameId: string }) {
  const [open, setOpen] = useState(true);
  const [connected, setConnected] = useState(false);
  const [me, setMe] = useState<{ id: string; username: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMe(d?.user ?? null))
      .catch(() => setMe(null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;

    const connect = async () => {
      try {
        const ticket = await fetchWsTicket();
        if (cancelled) return;
        ws = createPresenceSocket(ticket, (msg) => {
          if (msg.event !== "chat:message") return;
          const p = msg.payload as Partial<ChatMessage> & { gameId?: string };
          if (p.gameId !== gameId || typeof p.text !== "string" || typeof p.username !== "string") {
            return;
          }
          const next: ChatMessage = {
            id: typeof p.id === "string" ? p.id : crypto.randomUUID(),
            userId: typeof p.userId === "string" ? p.userId : "",
            username: p.username,
            text: p.text,
            sentAt: typeof p.sentAt === "string" ? p.sentAt : new Date().toISOString(),
          };
          setMessages((prev) => [...prev.slice(-(MAX_MESSAGES - 1)), next]);
        });
        ws.onopen = () => {
          if (cancelled) return;
          setConnected(true);
          ws?.send(JSON.stringify({ event: "chat:join", payload: { gameId } }));
        };
        ws.onclose = () => {
          if (!cancelled) setConnected(false);
        };
        ws.onerror = () => {
          if (!cancelled) setConnected(false);
        };
        wsRef.current = ws;
      } catch {
        if (!cancelled) setConnected(false);
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ event: "chat:leave", payload: { gameId } }));
      }
      ws?.close();
      wsRef.current = null;
    };
  }, [gameId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "/") {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim().slice(0, MAX_LEN);
    if (!text) return;

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event: "chat:send", payload: { gameId, text } }));
    } else {
      // Local echo fallback when unauthenticated or WS is offline
      setMessages((prev) => [
        ...prev.slice(-(MAX_MESSAGES - 1)),
        {
          id: crypto.randomUUID(),
          userId: me?.id ?? "local",
          username: me?.username ?? "You",
          text,
          sentAt: new Date().toISOString(),
        },
      ]);
    }
    setDraft("");
    inputRef.current?.blur();
  };

  return (
    <div className="fixed left-3 top-14 z-20 flex w-[calc(100vw-1.5rem)] max-w-xs flex-col gap-1.5 sm:w-72">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/15 bg-surface-0/80 px-2.5 text-[11px] font-medium text-zinc-200 backdrop-blur-sm transition-colors hover:border-zinc-500 hover:text-white"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-500"}`}
          />
          {open ? "Hide chat" : "Chat"}
        </button>
      </div>

      {open && (
        <div className="flex flex-col overflow-hidden rounded-lg border border-white/15 bg-surface-0/75 backdrop-blur-md">
          <div
            ref={listRef}
            className="flex max-h-36 min-h-[4rem] flex-col gap-1 overflow-y-auto px-2.5 py-2 text-xs sm:max-h-44"
          >
            {messages.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                {connected ? "Press / to chat" : "Local chat (sign in for live chat)"}
              </p>
            ) : (
              messages.map((m) => (
                <p key={m.id} className="break-words leading-snug text-zinc-200">
                  <span className="font-semibold text-white">{m.username}:</span>{" "}
                  <span>{m.text}</span>
                </p>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex border-t border-white/10">
            <input
              ref={inputRef}
              value={draft}
              maxLength={MAX_LEN}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  inputRef.current?.blur();
                }
              }}
              placeholder="Say something..."
              aria-label="Chat message"
              className="h-8 min-w-0 flex-1 bg-transparent px-2.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="px-2.5 text-[11px] font-semibold text-zinc-200 hover:text-white disabled:opacity-35"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
