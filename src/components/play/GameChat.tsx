"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-client";
import { acquireRoomClient, getRoomWsBaseUrl, releaseRoomClient } from "@/lib/room-client";
import { getOrCreateGuestIdentity } from "@/lib/guest";

interface ChatMessage {
  id: string;
  userId: string;
  username: string;
  text: string;
  sentAt: string;
}

const MAX_MESSAGES = 50;
const MAX_LEN = 200;
const COOLDOWN_MS = 300;

function makeMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function GameChat({
  gameId,
  onBubble,
}: {
  gameId: string;
  onBubble?: (bubble: { id: string; userId?: string; text: string }) => void;
}) {
  const [open, setOpen] = useState(true);
  const [connected, setConnected] = useState(false);
  const [rejoinTick, setRejoinTick] = useState(0);
  const [identity, setIdentity] = useState<{ id: string; username: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowser>>["channel"]> | null>(null);
  const roomClientRef = useRef<ReturnType<typeof acquireRoomClient>>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastSentRef = useRef(0);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const sendingRef = useRef(false);
  const identityRef = useRef<{ id: string; username: string } | null>(null);
  const onBubbleRef = useRef(onBubble);
  onBubbleRef.current = onBubble;

  const appendMessage = (msg: ChatMessage) => {
    if (seenIdsRef.current.has(msg.id)) return;
    seenIdsRef.current.add(msg.id);
    if (seenIdsRef.current.size > MAX_MESSAGES * 4) {
      const oldest = seenIdsRef.current.values().next().value;
      if (oldest) seenIdsRef.current.delete(oldest);
    }
    setMessages((prev) => [...prev.slice(-(MAX_MESSAGES - 1)), msg]);
    onBubbleRef.current?.({
      id: msg.id,
      userId: msg.userId || undefined,
      text: msg.text,
    });
  };

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setOpen(false);
    }
    const fallbackGuest = getOrCreateGuestIdentity();
    identityRef.current = fallbackGuest;
    setIdentity(fallbackGuest);

    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user?.id && d?.user?.username) {
          identityRef.current = d.user;
          setIdentity(d.user);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") setRejoinTick((t) => t + 1);
    };
    const handleOnline = () => setRejoinTick((t) => t + 1);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Prefer Durable Object WebSocket when NEXT_PUBLIC_ROOM_WS_URL is set, else fallback to Supabase Realtime
  useEffect(() => {
    if (getRoomWsBaseUrl() && identity?.id) {
      const client = acquireRoomClient(gameId, identity.id, identity.username);
      roomClientRef.current = client;
      const unsubStatus = client?.onStatus(setConnected);
      const unsubMsg = client?.subscribe((msg) => {
        if (msg.type !== "chat:message") return;
        if (typeof msg.text !== "string" || typeof msg.username !== "string") return;
        appendMessage({
          id: typeof msg.id === "string" ? msg.id : makeMessageId(),
          userId: typeof msg.userId === "string" ? msg.userId : "",
          username: msg.username,
          text: msg.text.slice(0, MAX_LEN),
          sentAt: typeof msg.sentAt === "string" ? msg.sentAt : new Date().toISOString(),
        });
      });

      return () => {
        unsubStatus?.();
        unsubMsg?.();
        roomClientRef.current = null;
        releaseRoomClient(gameId, identity.id);
        setConnected(false);
      };
    }

    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setConnected(false);
      return;
    }

    const channel = supabase.channel(`game:${gameId}`, {
      config: { broadcast: { self: true, ack: true } },
    });

    channel
      .on("broadcast", { event: "chat:message" }, ({ payload }) => {
        const p = payload as Partial<ChatMessage>;
        if (typeof p?.text !== "string" || typeof p?.username !== "string") return;
        appendMessage({
          id: typeof p.id === "string" ? p.id : makeMessageId(),
          userId: typeof p.userId === "string" ? p.userId : "",
          username: p.username,
          text: p.text.slice(0, MAX_LEN),
          sentAt: typeof p.sentAt === "string" ? p.sentAt : new Date().toISOString(),
        });
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setConnected(true);
        else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnected(false);
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      setConnected(false);
    };
  }, [gameId, identity?.id, identity?.username, rejoinTick]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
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

  const sendCurrentDraft = async () => {
    const text = (inputRef.current?.value ?? draft).trim().slice(0, MAX_LEN);
    if (!text || sendingRef.current) return;
    const now = Date.now();
    if (now - lastSentRef.current < COOLDOWN_MS) return;
    lastSentRef.current = now;
    sendingRef.current = true;

    // Slash emote commands (/wave, /hello, /dance, /e)
    const lower = text.toLowerCase();
    if (lower === "/wave" || lower === "/hello" || lower === "/dance" || lower === "/e" || lower === "/emote") {
      const emoteId = lower === "/dance" ? "dance" : lower === "/e" || lower === "/emote" ? "action" : "wave";
      window.dispatchEvent(new CustomEvent("cleave:emote", { detail: { id: emoteId } }));
      setDraft("");
      sendingRef.current = false;
      requestAnimationFrame(() => inputRef.current?.blur());
      return;
    }

    const currentIdentity = identityRef.current ?? getOrCreateGuestIdentity();
    const msg: ChatMessage = {
      id: makeMessageId(),
      userId: currentIdentity.id,
      username: currentIdentity.username,
      text,
      sentAt: new Date(now).toISOString(),
    };

    setDraft("");
    appendMessage(msg);

    try {
      const room = roomClientRef.current;
      if (room) {
        room.sendChat(msg);
      } else {
        const channel = channelRef.current;
        if (channel && connected) {
          const res = await channel.send({
            type: "broadcast",
            event: "chat:message",
            payload: msg,
          });
          if (res !== "ok") setRejoinTick((t) => t + 1);
        }
      }
    } catch {
      setRejoinTick((t) => t + 1);
    } finally {
      sendingRef.current = false;
      requestAnimationFrame(() => inputRef.current?.blur());
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendCurrentDraft();
  };

  return (
    <div
      className="fixed left-3 top-14 z-20 flex w-[calc(100vw-1.5rem)] max-w-xs flex-col sm:w-72"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={connected ? "Connected — open chat (/)" : "Offline — open chat (/)"}
          className="inline-flex h-8 w-fit items-center gap-2 rounded-md border border-white/20 bg-[#0f0f14]/85 px-3 text-xs font-medium text-zinc-100 backdrop-blur-md transition-colors hover:border-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span
            className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-400"}`}
          />
          Chat
        </button>
      ) : (
        <div className="flex flex-col overflow-hidden rounded-lg border border-white/20 bg-[#0f0f14]/85 shadow-card backdrop-blur-md">
          {/* Header with status dot + identity + inline Hide icon */}
          <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5">
            <div
              className="flex min-w-0 items-center gap-1.5"
              title={connected ? "Connected" : "Offline (local chat)"}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-400"}`}
              />
              <span className="truncate font-mono text-[11px] font-medium text-zinc-100">
                {identity?.username ?? "Player"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Hide chat"
              title="Hide chat"
              className="flex h-5 w-5 items-center justify-center rounded text-sm text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              ×
            </button>
          </div>

          {/* Message history */}
          <div
            ref={listRef}
            className="flex max-h-36 min-h-[3.5rem] flex-col gap-1 overflow-y-auto px-2.5 py-2 text-xs sm:max-h-44"
          >
            {messages.length === 0 ? (
              <p className="text-[11px] text-zinc-300">
                {connected ? "Press / to chat · E for emotes" : "Local chat — press / to type"}
              </p>
            ) : (
              messages.map((m) => (
                <p key={m.id} className="break-words leading-snug text-zinc-100">
                  <span className="font-semibold text-white">{m.username}:</span>{" "}
                  <span>{m.text}</span>
                </p>
              ))
            )}
          </div>

          {/* Active input row */}
          <form onSubmit={handleSubmit} className="flex border-t border-white/15 bg-black/25 focus-within:border-accent/70">
            <input
              ref={inputRef}
              value={draft}
              maxLength={MAX_LEN}
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") inputRef.current?.blur();
              }}
              onKeyUp={(e) => e.stopPropagation()}
              placeholder="Say something... (/ to focus)"
              aria-label="Chat message"
              className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-xs text-white placeholder-zinc-400 focus:outline-none"
            />
            {draft.trim() && (
              <button
                type="submit"
                onMouseDown={(e) => e.preventDefault()}
                className="px-3 text-[11px] font-semibold text-accent hover:text-accent-hover"
              >
                Send
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
