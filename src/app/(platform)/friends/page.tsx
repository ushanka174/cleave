"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AvatarHeadIcon } from "@/components/platform/AvatarHeadIcon";
import type { PresenceStatus } from "@/components/platform/StatusBadge";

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

type FriendsTab = "all" | "incoming" | "sent";

function FriendsContent() {
  const sp = useSearchParams();
  const query = (sp.get("q") ?? "").trim().toLowerCase();

  const [tab, setTab] = useState<FriendsTab>("all");
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<PendingReq[]>([]);
  const [outgoing, setOutgoing] = useState<PendingReq[]>([]);
  const [username, setUsername] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/discover`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const filteredFriends = query
    ? friends.filter((f) => f.username.toLowerCase().includes(query))
    : friends;

  return (
    <div className="grid grid-cols-12 gap-5">
      <div className="col-span-12 flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="type-display text-ink">Friends</h1>
          <p className="type-meta mt-0.5 text-ink-mute">
            {friends.filter((f) => f.status !== "OFFLINE").length} online · {friends.length} total
          </p>
        </div>

        <form onSubmit={sendRequest} className="flex w-full items-center gap-2 sm:w-auto">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Add by username..."
            aria-label="Friend username"
            className="type-meta h-9 min-w-0 flex-1 rounded-[3px] border border-surface-line bg-surface-1 px-3 text-ink placeholder-ink-mute focus:border-ink focus:outline-none sm:w-52 sm:flex-none"
          />
          <button
            type="submit"
            disabled={!username.trim()}
            className="type-meta h-9 rounded-[3px] bg-accent px-4 font-semibold text-[#2b2622] transition-colors hover:bg-accent-hover disabled:opacity-40"
          >
            Add
          </button>
        </form>
      </div>

      {feedback && (
        <p className="type-meta col-span-12 rounded-[3px] border border-surface-line bg-surface-1 px-3.5 py-2 text-ink-strong">
          {feedback}
        </p>
      )}

      {/* Tabs */}
      <div className="col-span-12 flex items-center gap-1 border-b border-surface-line">
        {(
          [
            { id: "all", label: `All (${filteredFriends.length})` },
            { id: "incoming", label: `Incoming (${incoming.length})` },
            { id: "sent", label: `Sent (${outgoing.length})` },
          ] as Array<{ id: FriendsTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`type-meta border-b-2 px-4 py-2.5 font-semibold transition-colors ${
              tab === t.id
                ? "border-ink text-ink"
                : "border-transparent text-ink-mute hover:text-ink-strong"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "all" && (
        <div className="col-span-12 grid grid-cols-12 gap-4">
          {filteredFriends.length === 0 ? (
            <div className="col-span-12 rounded-[4px] border border-dashed border-surface-line bg-surface-1 p-10 text-center">
              <p className="type-body font-semibold text-ink">
                {query ? `No friends match "${query}"` : "No friends yet"}
              </p>
              <p className="type-meta mt-1 text-ink-mute">
                Add someone by username above or share an invite link so they can join your worlds.
              </p>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="type-meta mt-4 rounded-[3px] border border-surface-line bg-surface-2 px-4 py-2 font-medium text-ink hover:border-ink-mute"
              >
                {copied ? "Invite link copied!" : "Copy Invite Link"}
              </button>
            </div>
          ) : (
            filteredFriends.map((f) => (
              <div
                key={f.id}
                className="col-span-12 flex flex-col justify-between gap-3 rounded-[4px] border border-surface-line bg-surface-1 p-4  sm:col-span-6 lg:col-span-4"
              >
                <div className="flex items-center gap-3">
                  <Link href={`/users/${encodeURIComponent(f.username)}`}>
                    <AvatarHeadIcon
                      username={f.username}
                      size="md"
                      online={f.status !== "OFFLINE"}
                    />
                  </Link>
                  <div className="min-w-0">
                    <Link
                      href={`/users/${encodeURIComponent(f.username)}`}
                      className="type-body block truncate font-semibold text-ink hover:text-accent"
                    >
                      {f.username}
                    </Link>
                    <p className="type-meta truncate text-ink-mute">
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
                      className="type-meta flex-1 rounded-[3px] bg-accent py-1.5 text-center font-semibold text-[#2b2622] hover:bg-accent-hover"
                    >
                      Join
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => unfriend(f.id)}
                    className="type-meta rounded-[3px] border border-surface-line px-3 py-1.5 text-ink-mute hover:border-red-500/40 hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "incoming" && (
        <div className="col-span-12">
          {incoming.length === 0 ? (
            <div className="rounded-[4px] border border-dashed border-surface-line bg-surface-1 p-8 text-center">
              <p className="type-meta text-ink-mute">No incoming friend requests.</p>
            </div>
          ) : (
            <div className="divide-y divide-surface-line overflow-hidden rounded-[4px] border border-surface-line bg-surface-1">
              {incoming.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-3">
                  <Link
                    href={`/users/${encodeURIComponent(r.user.username)}`}
                    className="flex items-center gap-3"
                  >
                    <AvatarHeadIcon username={r.user.username} size="sm" />
                    <span className="type-body font-medium text-ink hover:text-accent">
                      {r.user.username}
                    </span>
                  </Link>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => respond(r.id, "accept")}
                      className="type-meta rounded-md bg-accent px-3 py-1 font-semibold text-[#2b2622] hover:bg-accent-hover"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => respond(r.id, "decline")}
                      className="type-meta rounded-md border border-surface-line px-3 py-1 text-ink-body hover:bg-surface-2"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "sent" && (
        <div className="col-span-12">
          {outgoing.length === 0 ? (
            <div className="rounded-[4px] border border-dashed border-surface-line bg-surface-1 p-8 text-center">
              <p className="type-meta text-ink-mute">No pending outgoing requests.</p>
            </div>
          ) : (
            <div className="divide-y divide-surface-line overflow-hidden rounded-[4px] border border-surface-line bg-surface-1">
              {outgoing.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-3">
                  <Link
                    href={`/users/${encodeURIComponent(r.user.username)}`}
                    className="flex items-center gap-3"
                  >
                    <AvatarHeadIcon username={r.user.username} size="sm" />
                    <span className="type-body text-ink-strong hover:text-accent">
                      {r.user.username}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => respond(r.id, "decline")}
                    className="type-meta text-ink-mute hover:text-red-300"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function FriendsPage() {
  return (
    <Suspense fallback={<div className="type-meta text-ink-mute">Loading friends...</div>}>
      <FriendsContent />
    </Suspense>
  );
}
