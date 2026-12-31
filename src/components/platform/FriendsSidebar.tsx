"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusDot, type PresenceStatus } from "./StatusBadge";

interface FriendItem {
  id: string;
  username: string;
  avatarUrl: string | null;
  status: PresenceStatus;
  currentGame: {
    sessionId: string;
    id: string;
    title: string;
  } | null;
}

export function FriendsSidebar() {
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => {
      fetch("/api/friends")
        .then((r) => (r.ok ? r.json() : { friends: [] }))
        .then((d) => setFriends(d.friends ?? []))
        .catch(() => setFriends([]))
        .finally(() => setLoading(false));
    };
    load();
    window.addEventListener("cleave:auth-changed", load);
    return () => window.removeEventListener("cleave:auth-changed", load);
  }, []);

  return (
    <aside className="hidden w-64 shrink-0 border-l border-[#2e323b] bg-[#1a1c21] p-3 xl:flex xl:flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Friends ({friends.filter((f) => f.status !== "OFFLINE").length})
        </h2>
        <Link href="/friends" className="text-xs text-sky-400 hover:underline">
          See all
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2 text-xs text-zinc-500">Loading friends...</div>
      ) : friends.length === 0 ? (
        <div className="rounded-lg bg-[#121316] p-3 text-xs text-zinc-400">
          No friends online yet.{" "}
          <Link href="/friends" className="text-sky-400 hover:underline">
            Add friends
          </Link>
        </div>
      ) : (
        <ul className="space-y-2 overflow-y-auto">
          {friends.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-[#23262d]"
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-xs font-bold text-white">
                {f.username.slice(0, 2).toUpperCase()}
                <span className="absolute -bottom-0.5 -right-0.5">
                  <StatusDot status={f.status} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-zinc-100">{f.username}</p>
                <p className="truncate text-xs text-zinc-400">
                  {f.status === "IN_GAME" && f.currentGame
                    ? `Playing ${f.currentGame.title}`
                    : f.status === "ONLINE"
                      ? "Online"
                      : "Offline"}
                </p>
              </div>
              {f.status === "IN_GAME" && f.currentGame && (
                <Link
                  href={`/games/${f.currentGame.id}?joinFriend=${encodeURIComponent(f.id)}`}
                  className="rounded-md bg-[#00b06f] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#009960]"
                >
                  Join
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
