"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { GameCard, type GameCardData } from "@/components/platform/GameCard";

function DiscoverContent() {
  const sp = useSearchParams();
  const query = (sp.get("q") ?? "").toLowerCase();
  const [games, setGames] = useState<GameCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/games?page=1&limit=24")
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load worlds");
        return r.json();
      })
      .then((d) => setGames(d.items ?? []))
      .catch(() => setError("Could not load published worlds."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = query
    ? games.filter((g) => g.title.toLowerCase().includes(query))
    : games;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {query ? `Results for "${query}"` : "Worlds"}
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            {loading ? "Loading..." : `${filtered.length} published`}
          </p>
        </div>
        <Link
          href="/studio/new"
          className="rounded bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
        >
          New world
        </Link>
      </div>

      {error ? (
        <p className="rounded border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </p>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-lg border border-surface-line bg-surface-1" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-surface-line p-10 text-center">
          <p className="text-sm text-zinc-300">No published worlds match yet.</p>
          <Link href="/studio/new" className="mt-2 inline-block text-sm font-medium text-accent hover:underline">
            Build the first one in Studio
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {filtered.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-400">Loading...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
