"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GameCard, formatRelativeTime, type GameCardData } from "@/components/platform/GameCard";
import { WebglHero } from "@/components/platform/WebglHero";

const PAGE_SIZE = 24;

function DiscoverContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const query = (sp.get("q") ?? "").trim().toLowerCase();
  const scope = sp.get("scope") === "creators" ? "creators" : "worlds";

  const [games, setGames] = useState<GameCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const loadInitial = useCallback(() => {
    setLoading(true);
    setError(null);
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

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCurrentUserId(d?.user?.id ?? null))
      .catch(() => setCurrentUserId(null));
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

  const handleDeleted = (id: string) => {
    setGames((prev) => prev.filter((g) => g.id !== id));
    setTotal((prev) => Math.max(0, prev - 1));
  };

  const filtered = query
    ? games.filter((g) =>
        scope === "creators"
          ? g.owner.username.toLowerCase().includes(query)
          : g.title.toLowerCase().includes(query)
      )
    : games;

  const latestEditedLabel = formatRelativeTime(games[0]?.updatedAt);

  return (
    <div className="grid grid-cols-12 gap-5">
      {!query && (
        <WebglHero
          publishedCount={total || games.length}
          lastEditedLabel={latestEditedLabel}
        />
      )}

      <div
        id="worlds-grid"
        className="col-span-12 flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-3 pt-2"
      >
        <div>
          <h2 className="type-body font-semibold text-ink">
            {query
              ? `${scope === "creators" ? "Creators" : "Worlds"} matching "${query}"`
              : "Published worlds"}
          </h2>
          <p className="type-meta mt-0.5 text-ink-mute">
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
            className="type-meta rounded-md border border-surface-line bg-surface-1 px-3 py-1.5 text-ink-strong hover:border-ink-mute hover:text-ink"
          >
            Clear search
          </button>
        )}
      </div>

      {error ? (
        <div className="col-span-12 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-surface-line bg-surface-1 p-4">
          <p className="type-body text-ink-strong">{error}</p>
          <button
            type="button"
            onClick={loadInitial}
            className="type-meta rounded-md border border-surface-line bg-surface-2 px-3.5 py-1.5 font-medium text-ink hover:border-ink-mute"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="col-span-12 overflow-hidden rounded-[4px] border border-surface-line bg-surface-1 sm:col-span-6 lg:col-span-4 xl:col-span-3"
          >
            <div className="aspect-video w-full animate-pulse bg-surface-2" />
            <div className="space-y-2 p-3.5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-surface-2" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-surface-2" />
            </div>
          </div>
        ))
      ) : filtered.length === 0 ? (
        <div className="col-span-12 rounded-[4px] border border-dashed border-surface-line bg-surface-1 p-10 text-center">
          {query ? (
            <>
              <p className="type-body text-ink-strong">
                No loaded {scope === "creators" ? "creators" : "worlds"} match &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => router.push("/discover")}
                className="type-meta mt-4 rounded-[3px] border border-surface-line bg-surface-2 px-4 py-2 text-ink hover:border-ink-mute"
              >
                Clear search
              </button>
            </>
          ) : (
            <>
              <p className="type-body font-semibold text-ink">Create your first world</p>
              <p className="type-meta mt-1 text-ink-mute">
                Start from a baseplate in Studio and publish it here for others to play.
              </p>
              <Link
                href="/studio/new"
                className="type-meta mt-4 inline-block rounded-[3px] bg-accent px-4 py-2 font-semibold text-[#2b2622] hover:bg-accent-hover"
              >
                Open Studio
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          {filtered.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              currentUserId={currentUserId}
              onDeleted={handleDeleted}
            />
          ))}
          {games.length < total && (
            <div className="col-span-12 flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="type-meta rounded-[3px] border border-surface-line bg-surface-1 px-5 py-2.5 text-ink-strong hover:border-ink-mute hover:text-ink disabled:opacity-50"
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
    <Suspense fallback={<div className="type-meta text-ink-mute">Loading...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
