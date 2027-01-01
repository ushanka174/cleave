"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatusDot, type PresenceStatus } from "./StatusBadge";
import { AvatarHeadIcon } from "./AvatarHeadIcon";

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
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    fetch("/api/friends")
      .then((r) => {
        if (!r.ok) {
          if (r.status === 401) return { friends: [] };
          throw new Error("Failed");
        }
        return r.json();
      })
      .then((d) => setFriends(d.friends ?? []))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("cleave:auth-changed", load);
    return () => window.removeEventListener("cleave:auth-changed", load);
  }, [load]);

  const handleCopyInvite = async () => {
    try {
      const url = `${window.location.origin}/discover`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const onlineCount = friends.filter((f) => f.status !== "OFFLINE").length;

  return (
    <aside
      aria-label="Friends"
      className="hidden w-64 shrink-0 border-l border-surface-line bg-surface-0 p-3 xl:flex xl:flex-col"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="type-meta font-semibold uppercase tracking-wider text-ink-body">
          Friends ({onlineCount})
        </h2>
        <Link
          href="/friends"
          className="type-meta font-medium text-ink-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Manage
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2.5" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5 p-1.5">
              <div className="h-8 w-8 animate-pulse rounded-md bg-surface-2" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/3 animate-pulse rounded bg-surface-2" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-surface-2" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-[3px] border border-surface-line bg-surface-1 p-3">
          <p className="type-meta text-ink-body">Could not load friends.</p>
          <button
            type="button"
            onClick={load}
            className="type-meta mt-2.5 w-full rounded-md border border-surface-line bg-surface-2 px-3 py-1.5 font-medium text-ink hover:border-ink-mute"
          >
            Retry
          </button>
        </div>
      ) : friends.length === 0 ? (
        <div className="rounded-[3px] border border-dashed border-surface-line bg-surface-1 p-3.5">
          <p className="type-meta font-semibold text-ink">No friends yet</p>
          <p className="type-meta mt-1 leading-relaxed text-ink-mute">
            Friends can visit your worlds and collaborate on builds.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="type-meta w-full rounded-md border border-surface-line bg-surface-2 px-3 py-1.5 font-medium text-ink transition-colors hover:border-ink-mute hover:text-ink active:scale-[0.98]"
            >
              {copied ? "Invite link copied!" : "Invite via Link"}
            </button>
            <Link
              href="/friends"
              className="type-meta block w-full rounded-md border border-surface-line bg-surface-0 px-3 py-1.5 text-center font-medium text-ink-body transition-colors hover:border-ink-mute hover:text-ink active:scale-[0.98]"
            >
              Find Creators
            </Link>
          </div>
        </div>
      ) : (
        <ul className="space-y-1.5 overflow-y-auto">
          {friends.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2.5 rounded-md p-1.5 transition-colors hover:bg-surface-1"
            >
              <Link href={`/users/${encodeURIComponent(f.username)}`} className="shrink-0">
                <AvatarHeadIcon username={f.username} size="sm" online={f.status !== "OFFLINE"} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/users/${encodeURIComponent(f.username)}`}
                  className="type-meta block truncate font-medium text-ink hover:text-accent"
                >
                  {f.username}
                </Link>
                <p className="type-meta truncate text-ink-mute">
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
                  className="type-meta rounded-md bg-accent px-2 py-1 font-semibold text-[#2b2622] hover:bg-accent-hover"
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
