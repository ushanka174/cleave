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

  useEffect(() => {
    fetch("/api/games?page=1&limit=24")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setGames(d.items ?? []))
      .catch(() => setGames([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = query
    ? games.filter((g) => g.title.toLowerCase().includes(query))
    : games;

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#23262d] to-[#1a1c21] p-5 ring-1 ring-[#2e323b]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Discover</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Jump into published experiences or build your own in Studio.
          </p>
        </div>
        <Link
          href="/studio/new"
          className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-zinc-200"
        >
          Open Studio
        </Link>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            {query ? `Results for "${query}"` : "Recommended For You"}
          </h2>
          <span className="text-xs text-zinc-400">{filtered.length} games</span>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="aspect-square animate-pulse rounded-xl bg-[#1a1c21]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2e323b] p-10 text-center text-sm text-zinc-400">
            No published games found yet. Create and publish one in{" "}
            <Link href="/studio/new" className="text-sky-400 hover:underline">
              Studio
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filtered.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        )}
      </section>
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
