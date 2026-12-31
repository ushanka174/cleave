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
    <aside className="hidden w-60 shrink-0 border-l border-surface-line bg-surface-0 p-3 xl:flex xl:flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Friends ({friends.filter((f) => f.status !== "OFFLINE").length})
        </h2>
        <Link href="/friends" className="text-[11px] font-medium text-zinc-400 hover:text-white">
          Manage
        </Link>
      </div>

      {loading ? (
        <div className="text-xs text-zinc-500">Loading...</div>
      ) : friends.length === 0 ? (
        <div className="rounded-md border border-dashed border-surface-line bg-surface-1 p-3 text-xs text-zinc-400">
          No friends yet.{" "}
          <Link href="/friends" className="text-zinc-200 underline underline-offset-2 hover:text-white">
            Add friends
          </Link>
        </div>
      ) : (
        <ul className="space-y-1.5 overflow-y-auto">
          {friends.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2.5 rounded-md p-1.5 transition-colors hover:bg-surface-1"
            >
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-surface-line bg-surface-2 font-mono text-[11px] font-semibold text-zinc-200">
                {f.username.slice(0, 2).toUpperCase()}
                <span className="absolute -bottom-0.5 -right-0.5">
                  <StatusDot status={f.status} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-zinc-100">{f.username}</p>
                <p className="truncate text-[11px] text-zinc-500">
                  {f.status === "IN_GAME" && f.currentGame
                    ? f.currentGame.title
                    : f.status === "ONLINE"
                      ? "Online"
                      : "Offline"}
                </p>
              </div>
              {f.status === "IN_GAME" && f.currentGame && (
                <Link
                  href={`/play/${encodeURIComponent(f.currentGame.id)}?joinFriend=${encodeURIComponent(f.id)}`}
                  className="rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-white"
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
