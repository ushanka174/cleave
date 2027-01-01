"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-client";
import { acquireRoomClient, getRoomWsBaseUrl, releaseRoomClient } from "@/lib/room-client";
import { getOrCreateGuestIdentity, type PlayerIdentity } from "@/lib/guest";

interface PresentPlayer {
  id: string;
  username: string;
  isGuest: boolean;
  joinedAt: string;
}

export function PlayerHud({ gameId, inline = false }: { gameId: string; inline?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [me, setMe] = useState<PlayerIdentity | null>(null);
  const [players, setPlayers] = useState<PresentPlayer[]>([]);
  const [actionStatus, setActionStatus] = useState<Record<string, string>>({});

  useEffect(() => {
    const guest = getOrCreateGuestIdentity();
    setMe(guest);

    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user?.id && d?.user?.username) {
          setMe({ id: d.user.id, username: d.user.username, isGuest: false });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!me) return;

    if (getRoomWsBaseUrl()) {
      const client = acquireRoomClient(gameId, me.id, me.username);
      const byId = new Map<string, PresentPlayer>();
      byId.set(me.id, {
        id: me.id,
        username: me.username,
        isGuest: me.isGuest,
        joinedAt: new Date().toISOString(),
      });
      const flush = () => {
        const list = Array.from(byId.values());
        list.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
        setPlayers(list);
      };
      flush();

      const unsubStatus = client?.onStatus(setConnected);
      const unsubMsg = client?.subscribe((msg) => {
        if (msg.type === "room:snapshot" && Array.isArray(msg.players)) {
          byId.clear();
          for (const raw of msg.players) {
            const p = raw as { id?: unknown; username?: unknown };
            if (typeof p.id !== "string" || typeof p.username !== "string") continue;
            byId.set(p.id, {
              id: p.id,
              username: p.username,
              isGuest: p.id.startsWith("guest-"),
              joinedAt: new Date().toISOString(),
            });
          }
          flush();
        } else if (msg.type === "player:join" && msg.player) {
          const p = msg.player as { id?: unknown; username?: unknown };
          if (typeof p.id === "string" && typeof p.username === "string") {
            byId.set(p.id, {
              id: p.id,
              username: p.username,
              isGuest: p.id.startsWith("guest-"),
              joinedAt: new Date().toISOString(),
            });
            flush();
          }
        } else if (msg.type === "player:leave" && typeof msg.id === "string") {
          byId.delete(msg.id);
          flush();
        }
      });

      return () => {
        unsubStatus?.();
        unsubMsg?.();
        releaseRoomClient(gameId, me.id);
        setConnected(false);
      };
    }

    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setConnected(false);
      setPlayers([{ id: me.id, username: me.username, isGuest: me.isGuest, joinedAt: new Date().toISOString() }]);
      return;
    }

    const joinedAt = new Date().toISOString();
    const channel = supabase.channel(`presence:${gameId}`, {
      config: { presence: { key: me.id } },
    });

    const syncPlayers = () => {
      const state = channel.presenceState<PresentPlayer>();
      const list: PresentPlayer[] = [];
      for (const entries of Object.values(state)) {
        const latest = entries[entries.length - 1];
        if (latest?.id && latest?.username) {
          list.push(latest);
        }
      }
      list.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
      setPlayers(list);
    };

    channel
      .on("presence", { event: "sync" }, syncPlayers)
      .on("presence", { event: "join" }, syncPlayers)
      .on("presence", { event: "leave" }, syncPlayers)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          setConnected(true);
          await channel.track({
            id: me.id,
            username: me.username,
            isGuest: me.isGuest,
            joinedAt,
          });
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnected(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
      setConnected(false);
    };
  }, [gameId, me]);

  const sendFriendRequest = async (targetUserId: string) => {
    if (!me || me.isGuest) {
      setActionStatus((prev) => ({ ...prev, [targetUserId]: "Sign in first" }));
      return;
    }
    setActionStatus((prev) => ({ ...prev, [targetUserId]: "..." }));
    try {
      const res = await fetch("/api/friends/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setActionStatus((prev) => ({ ...prev, [targetUserId]: "Sent" }));
      } else {
        setActionStatus((prev) => ({
          ...prev,
          [targetUserId]: typeof data.error === "string" ? data.error : "Failed",
        }));
      }
    } catch {
      setActionStatus((prev) => ({ ...prev, [targetUserId]: "Error" }));
    }
  };

  const blockPlayer = async (targetUserId: string) => {
    if (!me || me.isGuest) {
      setActionStatus((prev) => ({ ...prev, [targetUserId]: "Sign in first" }));
      return;
    }
    setActionStatus((prev) => ({ ...prev, [targetUserId]: "..." }));
    try {
      const res = await fetch("/api/friends/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId }),
      });
      setActionStatus((prev) => ({
        ...prev,
        [targetUserId]: res.ok ? "Blocked" : "Failed",
      }));
    } catch {
      setActionStatus((prev) => ({ ...prev, [targetUserId]: "Error" }));
    }
  };

  return (
    <div className={inline ? "relative flex flex-col items-end" : "fixed right-3 top-3 z-20 flex flex-col items-end gap-1.5"}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={connected ? "Connected — open player list" : "Offline — open player list"}
        className="inline-flex h-8 items-center gap-2 rounded-md border border-white/20 bg-[#0f0f14]/85 px-2.5 text-xs font-medium text-zinc-100 backdrop-blur-md transition-colors hover:border-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="relative flex h-2 w-2">
          {connected && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              connected ? "bg-emerald-400" : "bg-zinc-500"
            }`}
          />
        </span>
        <span className="font-mono text-[11px]">{players.length || 1} online</span>
      </button>

      {expanded && (
        <div className="absolute right-0 top-10 w-[calc(100vw-1.5rem)] max-w-xs overflow-hidden rounded-lg border border-white/20 bg-[#0f0f14]/95 shadow-card backdrop-blur-md sm:w-72">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div>
              <h2 className="text-xs font-semibold text-white">Players ({players.length || 1})</h2>
              <p className="text-[10px] text-zinc-400">
                {connected ? "Connected live" : "Offline (local view)"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-surface-2 hover:text-white"
            >
              ×
            </button>
          </div>

          <ul className="max-h-64 divide-y divide-white/5 overflow-y-auto">
            {players.map((p) => {
              const isSelf = me?.id === p.id;
              const status = actionStatus[p.id];
              return (
                <li key={p.id} className="flex items-center gap-2.5 px-3 py-2">
                  <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-surface-line bg-surface-2 font-mono text-[10px] font-semibold text-zinc-200">
                    {p.username.slice(0, 2).toUpperCase()}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-surface-0 ${
                        connected ? "bg-emerald-400" : "bg-zinc-500"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-100">
                      {p.username}
                      {isSelf && <span className="ml-1 text-[10px] text-zinc-400">(you)</span>}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      {p.isGuest ? "Guest" : "Member"}
                    </p>
                  </div>

                  {!isSelf && !p.isGuest && (
                    <div className="flex shrink-0 items-center gap-1">
                      {status ? (
                        <span className="font-mono text-[10px] text-zinc-400">{status}</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => sendFriendRequest(p.id)}
                            className="rounded bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-950 hover:bg-white"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => blockPlayer(p.id)}
                            className="rounded border border-white/15 px-1.5 py-1 text-[10px] text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                          >
                            Block
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
