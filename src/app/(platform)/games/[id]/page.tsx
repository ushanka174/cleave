"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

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
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const joinFriend = sp.get("joinFriend");

  const [game, setGame] = useState<GameDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/games/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setGame(d?.game ?? null))
      .catch(() => setGame(null))
      .finally(() => setLoading(false));
  }, [id]);

  const handlePlay = () => {
    setStatusMsg(
      joinFriend
        ? `Ready to connect to friend ${joinFriend}'s session via /ws/presence (session:join).`
        : "Launching game session... Wire this button to your game runtime client URL."
    );
  };

  if (loading) {
    return <div className="text-sm text-zinc-400">Loading experience...</div>;
  }

  if (!game) {
    return (
      <div className="rounded-xl bg-[#1a1c21] p-8 text-center">
        <p className="text-sm text-zinc-300">Experience not found or still private.</p>
        <Link href="/discover" className="mt-3 inline-block text-sm text-sky-400 hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="grid gap-6 rounded-2xl bg-[#1a1c21] p-6 ring-1 ring-[#2e323b] md:grid-cols-[1.4fr_1fr]">
        <div className="aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-zinc-800 via-zinc-900 to-black">
          {game.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={game.thumbnailUrl} alt={game.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-5xl font-black text-zinc-700">
              {game.title.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-white">{game.title}</h1>
            <p className="mt-1 text-sm text-zinc-400">
              By <span className="font-medium text-zinc-200">{game.owner.username}</span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">
              {game.description || "No description provided yet."}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={handlePlay}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-[#00b06f] text-base font-bold text-white transition hover:bg-[#009960]"
            >
              {joinFriend ? "Join Friend" : "Play"}
            </button>
            <Link
              href={`/studio/${game.id}`}
              className="flex h-10 w-full items-center justify-center rounded-xl bg-[#23262d] text-sm font-medium text-zinc-200 hover:bg-[#2e323b]"
            >
              Open in Studio
            </Link>
            {statusMsg && (
              <p className="rounded-lg bg-[#121316] p-2.5 text-xs text-emerald-300 ring-1 ring-emerald-500/30">
                {statusMsg}
              </p>
            )}
          </div>
        </div>
      </div>

      <section className="rounded-2xl bg-[#1a1c21] p-6 ring-1 ring-[#2e323b]">
        <h2 className="text-base font-bold text-white">About</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-zinc-500">Status</p>
            <p className="font-medium text-zinc-200">{game.isPublished ? "Published" : "Draft"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Last Updated</p>
            <p className="font-medium text-zinc-200">
              {new Date(game.updatedAt).toLocaleDateString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Creator</p>
            <p className="font-medium text-zinc-200">{game.owner.username}</p>
          </div>
        </div>
      </section>
    </div>
  );
}


export default function GameDetailPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-400">Loading experience...</div>}>
      <GameDetailContent />
    </Suspense>
  );
}
