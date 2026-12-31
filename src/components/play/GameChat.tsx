"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-client";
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
const COOLDOWN_MS = 350;

export function GameChat({
  gameId,
  onBubble,
}: {
  gameId: string;
  onBubble?: (bubble: { id: string; userId?: string; text: string }) => void;
}) {
  const [open, setOpen] = useState(true);
  const [connected, setConnected] = useState(false);
  const [identity, setIdentity] = useState<{ id: string; username: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowser>>["channel"]> | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastSentRef = useRef(0);
  const identityRef = useRef<{ id: string; username: string } | null>(null);
  const onBubbleRef = useRef(onBubble);
  onBubbleRef.current = onBubble;

  useEffect(() => {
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
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setConnected(false);
      return;
    }

    const channel = supabase.channel(`game:${gameId}`, {
      config: { broadcast: { self: true } },
    });

    channel
      .on("broadcast", { event: "chat:message" }, ({ payload }) => {
        const p = payload as Partial<ChatMessage>;
        if (typeof p?.text !== "string" || typeof p?.username !== "string") return;
        const next: ChatMessage = {
          id: typeof p.id === "string" ? p.id : crypto.randomUUID(),
          userId: typeof p.userId === "string" ? p.userId : "",
          username: p.username,
          text: p.text.slice(0, MAX_LEN),
          sentAt: typeof p.sentAt === "string" ? p.sentAt : new Date().toISOString(),
        };
        setMessages((prev) => [...prev.slice(-(MAX_MESSAGES - 1)), next]);
        onBubbleRef.current?.({
          id: next.id,
          userId: next.userId || undefined,
          text: next.text,
        });
      })
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      setConnected(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim().slice(0, MAX_LEN);
    if (!text) return;
    const now = Date.now();
    if (now - lastSentRef.current < COOLDOWN_MS) return;
    lastSentRef.current = now;

    const currentIdentity = identityRef.current ?? getOrCreateGuestIdentity();
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      userId: currentIdentity.id,
      username: currentIdentity.username,
      text,
      sentAt: new Date(now).toISOString(),
    };

    const channel = channelRef.current;
    if (channel && connected) {
      await channel.send({
        type: "broadcast",
        event: "chat:message",
        payload: msg,
      });
    } else {
      setMessages((prev) => [...prev.slice(-(MAX_MESSAGES - 1)), msg]);
      onBubbleRef.current?.({ id: msg.id, userId: msg.userId, text: msg.text });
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
        {identity && (
          <span className="rounded-md border border-white/10 bg-surface-0/70 px-2 py-1 font-mono text-[10px] text-zinc-400 backdrop-blur-sm">
            {identity.username}
          </span>
        )}
      </div>

      {open && (
        <div className="flex flex-col overflow-hidden rounded-lg border border-white/15 bg-surface-0/75 backdrop-blur-md">
          <div
            ref={listRef}
            className="flex max-h-36 min-h-[4rem] flex-col gap-1 overflow-y-auto px-2.5 py-2 text-xs sm:max-h-44"
          >
            {messages.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                {connected ? "Press / to chat" : "Local chat (add Supabase Realtime keys for live chat)"}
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
