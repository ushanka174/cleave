"use client";

import Link from "next/link";

export interface GameCardData {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
  owner: { username: string };
  _count?: { sessions: number };
}

export function GameCard({ game }: { game: GameCardData }) {
  const activeCount = game._count?.sessions ?? 0;

  return (
    <Link
      href={`/games/${game.id}`}
      className="group col-span-12 block overflow-hidden rounded-xl border border-surface-line bg-surface-1 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 active:scale-[0.99] sm:col-span-6 lg:col-span-4 xl:col-span-3"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
          alt={game.title}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        {activeCount > 0 && (
          <span className="type-meta absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-surface-0/85 px-2.5 py-0.5 text-zinc-100 backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            {activeCount} live
          </span>
        )}
      </div>

      <div className="border-t border-surface-line/80 px-3.5 py-3">
        <h3 className="type-body truncate font-semibold text-zinc-100 transition-colors group-hover:text-white">
          {game.title}
        </h3>
        <p className="type-meta mt-0.5 truncate text-zinc-400">
          {game.owner.username}
        </p>
      </div>
    </Link>
  );
}
