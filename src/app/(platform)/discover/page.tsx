"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GameCard, type GameCardData } from "@/components/platform/GameCard";
import { WebglHero } from "@/components/platform/WebglHero";

const PAGE_SIZE = 24;

function DiscoverContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const query = (sp.get("q") ?? "").trim().toLowerCase();
  const [games, setGames] = useState<GameCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    fetch(`/api/games?page=1&limit=${PAGE_SIZE}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load worlds");
        return r.json();
      })
      .then((d) => {
        setGames(d.items ?? []);
        setTotal(typeof d.total === "number" ? d.total : (d.items?.length ?? 0));
      })
      .catch(() => setError("Could not load published worlds."))
      .finally(() => setLoading(false));
  }, []);

  const loadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/games?page=${nextPage}&limit=${PAGE_SIZE}`);
      if (!res.ok) throw new Error("Failed to load more");
      const d = await res.json();
      setGames((prev) => {
        const seen = new Set(prev.map((g) => g.id));
        const additions = (d.items ?? []).filter((g: GameCardData) => !seen.has(g.id));
        return [...prev, ...additions];
      });
      setPage(nextPage);
      if (typeof d.total === "number") setTotal(d.total);
    } catch {
      setError("Could not load more worlds.");
    } finally {
      setLoadingMore(false);
    }
  };

  const filtered = query
    ? games.filter((g) => g.title.toLowerCase().includes(query))
    : games;

  return (
    <div className="grid grid-cols-12 gap-5">
      {!query && <WebglHero publishedCount={total || games.length} />}

      <div
        id="worlds-grid"
        className="col-span-12 flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-3 pt-2"
      >
        <div>
          <h2 className="type-body font-semibold text-white">
            {query ? `Results for "${query}"` : "Published worlds"}
          </h2>
          <p className="type-meta mt-0.5 text-zinc-400">
            {loading
              ? "Loading..."
              : query
                ? `${filtered.length} matching of ${games.length} loaded`
                : `${total || filtered.length} available`}
          </p>
        </div>
        {query && (
          <button
            type="button"
            onClick={() => router.push("/discover")}
            className="type-meta rounded-md border border-surface-line bg-surface-1 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 hover:text-white"
          >
            Clear search
          </button>
        )}
      </div>

      {error ? (
        <p className="type-body col-span-12 rounded-xl border border-surface-line bg-surface-1 p-4 text-zinc-200">
          {error}
        </p>
      ) : loading ? (
        Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="col-span-12 overflow-hidden rounded-xl border border-surface-line bg-surface-1 sm:col-span-6 lg:col-span-4 xl:col-span-3"
          >
            <div className="aspect-video w-full animate-pulse bg-surface-2" />
            <div className="space-y-2 p-3.5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-surface-2" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-surface-2" />
            </div>
          </div>
        ))
      ) : filtered.length === 0 ? (
        <div className="col-span-12 rounded-xl border border-dashed border-surface-line p-12 text-center">
          {query ? (
            <>
              <p className="type-body text-zinc-300">No loaded worlds match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => router.push("/discover")}
                className="type-meta mt-4 rounded-lg border border-surface-line bg-surface-1 px-4 py-2 text-zinc-100 hover:border-zinc-500"
              >
                Clear search
              </button>
            </>
          ) : (
            <>
              <p className="type-body text-zinc-300">No published worlds yet.</p>
              <Link
                href="/studio/new"
                className="type-meta mt-3 inline-block text-accent hover:underline"
              >
                Build the first world in Studio
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          {filtered.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
          {games.length < total && (
            <div className="col-span-12 flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="type-meta rounded-lg border border-surface-line bg-surface-1 px-5 py-2.5 text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50"
              >
                {loadingMore ? "Loading..." : `Load more (${total - games.length} left)`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="type-meta text-zinc-400">Loading...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
