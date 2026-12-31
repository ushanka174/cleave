"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatusDot, type PresenceStatus } from "@/components/platform/StatusBadge";

interface FriendItem {
  id: string;
  username: string;
  avatarUrl: string | null;
  status: PresenceStatus;
  currentGame: { sessionId: string; id: string; title: string } | null;
}

interface PendingReq {
  id: string;
  user: { id: string; username: string; avatarUrl: string | null };
  createdAt: string;
}

export default function FriendsPage() {
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<PendingReq[]>([]);
  const [outgoing, setOutgoing] = useState<PendingReq[]>([]);
  const [username, setUsername] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [fRes, rRes] = await Promise.all([fetch("/api/friends"), fetch("/api/friends/requests")]);
    if (fRes.ok) {
      const fd = await fRes.json();
      setFriends(fd.friends ?? []);
    }
    if (rRes.ok) {
      const rd = await rRes.json();
      setIncoming(rd.incoming ?? []);
      setOutgoing(rd.outgoing ?? []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const sendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/friends/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setUsername("");
      setFeedback("Request sent.");
      loadAll();
    } else {
      setFeedback(data.error ?? "Could not send request.");
    }
  };

  const respond = async (id: string, action: "accept" | "decline") => {
    setFeedback(null);
    const res = await fetch(`/api/friends/requests/${id}/${action}`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFeedback(typeof data.error === "string" ? data.error : `Could not ${action} request.`);
      return;
    }
    loadAll();
  };

  const unfriend = async (userId: string) => {
    setFeedback(null);
    const res = await fetch(`/api/friends/${userId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFeedback(typeof data.error === "string" ? data.error : "Could not remove friend.");
      return;
    }
    loadAll();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Friends</h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            {friends.filter((f) => f.status !== "OFFLINE").length} online · {friends.length} total
          </p>
        </div>

        <form onSubmit={sendRequest} className="flex w-full items-center gap-2 sm:w-auto">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            aria-label="Friend username"
            className="h-9 min-w-0 flex-1 rounded-md border border-surface-line bg-surface-1 px-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-500 sm:w-52 sm:flex-none"
          />
          <button
            type="submit"
            disabled={!username.trim()}
            className="h-9 rounded bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-40"
          >
            Add
          </button>
        </form>
      </div>

      {feedback && (
        <p className="rounded border border-surface-line bg-surface-1 px-3 py-2 text-xs text-zinc-200">
          {feedback}
        </p>
      )}

      {incoming.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Incoming ({incoming.length})
          </h2>
          <div className="divide-y divide-surface-line overflow-hidden rounded-lg border border-surface-line bg-surface-1">
            {incoming.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-zinc-100">{r.user.username}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => respond(r.id, "accept")}
                    className="rounded bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => respond(r.id, "decline")}
                    className="rounded border border-surface-line px-3 py-1 text-xs text-zinc-300 hover:bg-surface-2"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          All friends
        </h2>
        {friends.length === 0 ? (
          <div className="rounded-lg border border-dashed border-surface-line p-8 text-center text-sm text-zinc-400">
            No friends yet. Add someone by username above.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {friends.map((f) => (
              <div
                key={f.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-surface-line bg-surface-1 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="relative flex h-10 w-10 items-center justify-center rounded bg-surface-2 font-display text-sm font-bold text-white">
                    {f.username.slice(0, 2).toUpperCase()}
                    <span className="absolute -bottom-0.5 -right-0.5">
                      <StatusDot status={f.status} />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{f.username}</p>
                    <p className="truncate text-xs text-zinc-400">
                      {f.status === "IN_GAME" && f.currentGame
                        ? `Playing ${f.currentGame.title}`
                        : f.status === "ONLINE"
                          ? "Online"
                          : "Offline"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {f.status === "IN_GAME" && f.currentGame && (
                    <Link
                      href={`/play/${encodeURIComponent(f.currentGame.id)}?joinFriend=${encodeURIComponent(f.id)}`}
                      className="flex-1 rounded bg-zinc-100 py-1.5 text-center text-xs font-semibold text-zinc-950 hover:bg-white"
                    >
                      Join
                    </Link>
                  )}
                  <button
                    onClick={() => unfriend(f.id)}
                    className="rounded border border-surface-line px-2.5 py-1.5 text-xs text-zinc-400 hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Sent ({outgoing.length})
          </h2>
          <div className="divide-y divide-surface-line overflow-hidden rounded-lg border border-surface-line bg-surface-1">
            {outgoing.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-sm text-zinc-300">
                <span>{r.user.username}</span>
                <button
                  onClick={() => respond(r.id, "decline")}
                  className="text-xs text-zinc-500 hover:text-red-300"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
