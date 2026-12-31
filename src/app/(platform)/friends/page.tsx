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
      setFeedback("Friend request sent.");
      loadAll();
    } else {
      setFeedback(data.error ?? "Failed to send request.");
    }
  };

  const respond = async (id: string, action: "accept" | "decline") => {
    await fetch(`/api/friends/requests/${id}/${action}`, { method: "POST" });
    loadAll();
  };

  const unfriend = async (userId: string) => {
    await fetch(`/api/friends/${userId}`, { method: "DELETE" });
    loadAll();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Friends</h1>
        <form onSubmit={sendRequest} className="flex items-center gap-2">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Add by username..."
            className="rounded-lg bg-[#1a1c21] px-3 py-1.5 text-sm text-zinc-100 ring-1 ring-[#2e323b] focus:outline-none focus:ring-sky-500"
          />
          <button
            type="submit"
            disabled={!username.trim()}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
          >
            Add Friend
          </button>
        </form>
      </div>

      {feedback && (
        <div className="rounded-lg bg-[#1a1c21] px-3 py-2 text-xs text-zinc-200 ring-1 ring-[#2e323b]">
          {feedback}
        </div>
      )}

      {incoming.length > 0 && (
        <section className="space-y-2 rounded-xl bg-[#1a1c21] p-4 ring-1 ring-[#2e323b]">
          <h2 className="text-sm font-bold text-white">Incoming Requests ({incoming.length})</h2>
          {incoming.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-lg bg-[#121316] p-3">
              <span className="text-sm font-medium text-zinc-100">{r.user.username}</span>
              <div className="flex gap-2">
                <button
                  onClick={() => respond(r.id, "accept")}
                  className="rounded-md bg-[#00b06f] px-3 py-1 text-xs font-semibold text-white hover:bg-[#009960]"
                >
                  Accept
                </button>
                <button
                  onClick={() => respond(r.id, "decline")}
                  className="rounded-md bg-[#23262d] px-3 py-1 text-xs text-zinc-300 hover:bg-[#2e323b]"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">
          Friends ({friends.length})
        </h2>
        {friends.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2e323b] p-8 text-center text-sm text-zinc-400">
            No friends yet. Send a request by username above.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {friends.map((f) => (
              <div
                key={f.id}
                className="flex flex-col justify-between gap-3 rounded-xl bg-[#1a1c21] p-4 ring-1 ring-[#2e323b]"
              >
                <div className="flex items-center gap-3">
                  <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-zinc-700 text-sm font-bold text-white">
                    {f.username.slice(0, 2).toUpperCase()}
                    <span className="absolute -bottom-0.5 -right-0.5">
                      <StatusDot status={f.status} />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{f.username}</p>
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
                      href={`/games/${f.currentGame.id}?joinFriend=${encodeURIComponent(f.id)}`}
                      className="flex-1 rounded-lg bg-[#00b06f] py-1.5 text-center text-xs font-semibold text-white hover:bg-[#009960]"
                    >
                      Join Game
                    </Link>
                  )}
                  <button
                    onClick={() => unfriend(f.id)}
                    className="rounded-lg bg-[#23262d] px-3 py-1.5 text-xs text-zinc-400 hover:text-red-400"
                  >
                    Unfriend
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="space-y-2 rounded-xl bg-[#1a1c21] p-4 ring-1 ring-[#2e323b]">
          <h2 className="text-sm font-bold text-zinc-300">Sent Requests ({outgoing.length})</h2>
          {outgoing.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm text-zinc-400">
              <span>{r.user.username}</span>
              <button
                onClick={() => respond(r.id, "decline")}
                className="text-xs text-zinc-500 hover:text-red-400"
              >
                Cancel
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
