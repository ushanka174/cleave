"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GameCard, type GameCardData } from "@/components/platform/GameCard";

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {query ? `Results for "${query}"` : "Worlds"}
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            {loading
              ? "Loading..."
              : query
                ? `${filtered.length} matching of ${games.length} loaded`
                : `${total || filtered.length} published`}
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-lg border border-surface-line bg-surface-1">
              <div className="aspect-video w-full animate-pulse bg-surface-2" />
              <div className="space-y-2 p-2.5">
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-surface-2" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-surface-2" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-surface-line p-10 text-center">
          {query ? (
            <>
              <p className="text-sm text-zinc-300">No loaded worlds match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => router.push("/discover")}
                className="mt-3 rounded border border-surface-line bg-surface-1 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-surface-2"
              >
                Clear search
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-300">No published worlds match yet.</p>
              <Link href="/studio/new" className="mt-2 inline-block text-sm font-medium text-accent hover:underline">
                Build the first one in Studio
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
          {games.length < total && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded border border-surface-line bg-surface-1 px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white disabled:opacity-50"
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
    <Suspense fallback={<div className="text-sm text-zinc-400">Loading...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
