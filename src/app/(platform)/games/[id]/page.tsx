"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

interface GameDetail {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  isPublished: boolean;
  updatedAt: string;
  owner: { id: string; username: string };
}

function GameDetailContent() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const joinFriend = sp.get("joinFriend");

  const [game, setGame] = useState<GameDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/games/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setGame(d?.game ?? null))
      .catch(() => setGame(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="aspect-video w-full rounded-lg border border-surface-line bg-surface-1" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-surface-line bg-surface-1 p-8 text-center">
        <p className="text-sm text-zinc-300">World not found or still private.</p>
        <Link href="/discover" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  const handlePlay = () => {
    router.push(
      `/play/${encodeURIComponent(id)}${joinFriend ? `?joinFriend=${encodeURIComponent(joinFriend)}` : ""}`
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="grid gap-6 border-b border-surface-line pb-6 md:grid-cols-[1.5fr_1fr]">
        <div className="aspect-video overflow-hidden rounded-lg border border-surface-line bg-surface-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
            alt={game.title}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              {game.title}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              By <span className="font-medium text-zinc-200">{game.owner.username}</span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">
              {game.description || "No description yet."}
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={handlePlay}
              className="h-11 w-full rounded bg-zinc-100 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              {joinFriend ? "Join Friend" : "Play"}
            </button>
            <Link
              href={`/studio/${game.id}`}
              className="flex h-9 w-full items-center justify-center rounded border border-surface-line bg-surface-1 text-sm font-medium text-zinc-200 transition-colors hover:bg-surface-2"
            >
              Edit in Studio
            </Link>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-6 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-zinc-500">Status</dt>
          <dd className="mt-0.5 font-medium text-zinc-200">
            {game.isPublished ? "Published" : "Draft"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Updated</dt>
          <dd className="mt-0.5 font-mono text-xs text-zinc-200">
            {new Date(game.updatedAt).toLocaleDateString()}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Controls</dt>
          <dd className="mt-0.5 font-mono text-xs text-zinc-300">
            WASD · Space · I/O · Esc
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default function GameDetailPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-400">Loading world...</div>}>
      <GameDetailContent />
    </Suspense>
  );
}
