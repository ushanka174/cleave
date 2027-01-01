"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AvatarHeadIcon } from "@/components/platform/AvatarHeadIcon";
import { AvatarPreview3D } from "@/components/platform/AvatarPreview3D";
import { GameCard, type GameCardData } from "@/components/platform/GameCard";
import type { AvatarSkin } from "@/engine/playerRig";

interface ProfileData {
  id: string;
  username: string;
  bio: string;
  status: string;
  createdAt: string | null;
  avatarSkin: AvatarSkin;
  publishedGames: GameCardData[];
}

export default function UserProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [me, setMe] = useState<{ id: string; username: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState("");
  const [bioSaving, setBioSaving] = useState(false);
  const [bioMsg, setBioMsg] = useState<string | null>(null);
  const [friendMsg, setFriendMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      fetch(`/api/users/${encodeURIComponent(username)}`).then(async (r) => {
        if (!r.ok) throw new Error(r.status === 404 ? "Player not found." : "Could not load profile.");
        return r.json();
      }),
      fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([profRes, meRes]) => {
        setProfile(profRes.profile);
        setBioDraft(profRes.profile?.bio ?? "");
        setMe(meRes?.user ?? null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load profile."))
      .finally(() => setLoading(false));
  }, [username]);

  const isSelf = Boolean(me && profile && me.id === profile.id);
  const isOnline = profile?.status === "ONLINE" || profile?.status === "IN_GAME";

  const handleSaveBio = async () => {
    setBioSaving(true);
    setBioMsg(null);
    try {
      const res = await fetch("/api/me/bio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bio: bioDraft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save bio");
      setProfile((prev) => (prev ? { ...prev, bio: data.bio } : prev));
      setEditingBio(false);
      setBioMsg("Bio updated");
      setTimeout(() => setBioMsg(null), 2000);
    } catch (e) {
      setBioMsg(e instanceof Error ? e.message : "Could not save bio");
    } finally {
      setBioSaving(false);
    }
  };

  const handleAddFriend = async () => {
    if (!profile) return;
    setFriendMsg("Sending...");
    try {
      const res = await fetch("/api/friends/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: profile.id }),
      });
      const data = await res.json().catch(() => ({}));
      setFriendMsg(res.ok ? "Request sent" : data.error || "Could not send request");
    } catch {
      setFriendMsg("Error");
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-12 gap-5">
        <div className="col-span-12 h-36 animate-pulse rounded-2xl border border-surface-line bg-surface-1" />
        <div className="col-span-12 h-80 animate-pulse rounded-2xl border border-surface-line bg-surface-1 lg:col-span-4" />
        <div className="col-span-12 h-80 animate-pulse rounded-2xl border border-surface-line bg-surface-1 lg:col-span-8" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-xl border border-surface-line bg-surface-1 p-8 text-center">
        <p className="type-body font-semibold text-white">{error ?? "Player not found"}</p>
        <Link href="/discover" className="type-meta mt-3 inline-block text-accent hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  const joinedLabel = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })
    : null;

  return (
    <div className="grid grid-cols-12 gap-5">
      {/* Profile header card */}
      <section className="col-span-12 flex flex-col gap-5 rounded-2xl border border-surface-line bg-surface-1 p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <AvatarHeadIcon
            username={profile.username}
            skin={profile.avatarSkin}
            size="xl"
            online={isOnline}
          />
          <div className="min-w-0">
            <h1 className="type-display truncate text-white">{profile.username}</h1>
            <p className="type-meta mt-1 text-zinc-300">
              {profile.status === "IN_GAME"
                ? "In a world"
                : isOnline
                  ? "Online"
                  : "Offline"}
              {joinedLabel ? ` · Joined ${joinedLabel}` : ""} · {profile.publishedGames.length}{" "}
              {profile.publishedGames.length === 1 ? "world" : "worlds"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSelf ? (
            <Link
              href="/avatar"
              className="type-meta rounded-lg bg-accent px-4 py-2 font-semibold text-zinc-950 hover:bg-accent-hover"
            >
              Customize Avatar
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleAddFriend}
              className="type-meta rounded-lg bg-accent px-4 py-2 font-semibold text-zinc-950 hover:bg-accent-hover"
            >
              {friendMsg || "Add Friend"}
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="type-meta rounded-lg border border-surface-line bg-surface-2 px-4 py-2 font-medium text-zinc-100 hover:border-zinc-400"
          >
            {copied ? "Link copied!" : "Share Profile"}
          </button>
        </div>
      </section>

      {/* Left: 3D Avatar Preview */}
      <section className="col-span-12 overflow-hidden rounded-2xl border border-surface-line bg-surface-1 shadow-card lg:col-span-4">
        <div className="border-b border-surface-line px-4 py-3">
          <h2 className="type-body font-semibold text-white">Avatar</h2>
          <p className="type-meta text-zinc-400">Drag to rotate · Scroll to zoom</p>
        </div>
        <div className="h-[340px] w-full bg-surface-0">
          <AvatarPreview3D skin={profile.avatarSkin} />
        </div>
      </section>

      {/* Right: Bio + Published Worlds */}
      <div className="col-span-12 flex flex-col gap-5 lg:col-span-8">
        {/* About / Bio */}
        <section className="rounded-2xl border border-surface-line bg-surface-1 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-body font-semibold text-white">About</h2>
            {isSelf && !editingBio && (
              <button
                type="button"
                onClick={() => setEditingBio(true)}
                className="type-meta rounded-md border border-surface-line bg-surface-2 px-2.5 py-1 text-zinc-200 hover:text-white"
              >
                Edit bio
              </button>
            )}
          </div>

          {editingBio ? (
            <div className="mt-3 space-y-2.5">
              <textarea
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                maxLength={280}
                rows={3}
                placeholder="Tell players what you build..."
                className="type-meta w-full rounded-lg border border-surface-line bg-surface-0 p-3 text-zinc-100 placeholder-zinc-400 focus:border-accent focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <span className="type-meta text-zinc-400">{bioDraft.length}/280</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBio(false);
                      setBioDraft(profile.bio);
                    }}
                    className="type-meta rounded-md border border-surface-line px-3 py-1.5 text-zinc-300 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={bioSaving}
                    onClick={handleSaveBio}
                    className="type-meta rounded-md bg-accent px-3 py-1.5 font-semibold text-zinc-950 hover:bg-accent-hover disabled:opacity-50"
                  >
                    {bioSaving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="type-body mt-2 whitespace-pre-wrap text-zinc-300">
              {profile.bio ? profile.bio : isSelf ? "No bio yet. Add a short intro for players visiting your profile." : "This player hasn't written a bio yet."}
            </p>
          )}
          {bioMsg && <p className="type-meta mt-2 text-accent">{bioMsg}</p>}
        </section>

        {/* Published Worlds */}
        <section className="grid grid-cols-12 gap-4">
          <div className="col-span-12 border-b border-surface-line pb-2">
            <h2 className="type-body font-semibold text-white">Published Worlds</h2>
          </div>
          {profile.publishedGames.length === 0 ? (
            <div className="col-span-12 rounded-xl border border-dashed border-surface-line bg-surface-1 p-8 text-center">
              <p className="type-meta text-zinc-300">No published worlds yet.</p>
            </div>
          ) : (
            profile.publishedGames.map((game) => (
              <div key={game.id} className="col-span-12 sm:col-span-6">
                <GameCard game={game} currentUserId={me?.id ?? null} />
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
