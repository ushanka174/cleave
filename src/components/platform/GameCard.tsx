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
  const liveCount = game._count?.sessions ?? 0;

  return (
    <Link
      href={`/games/${game.id}`}
      className="group block overflow-hidden rounded-lg border border-surface-line bg-surface-1 transition-colors hover:border-zinc-500"
    >
      <div className="aspect-square w-full overflow-hidden bg-surface-2">
        {game.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={game.thumbnailUrl}
            alt={game.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-zinc-500">
            {game.title.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>

      <div className="p-2.5">
        <h3 className="truncate text-sm font-semibold text-zinc-100">{game.title}</h3>
        <div className="mt-0.5 flex items-center justify-between text-xs text-zinc-400">
          <span className="truncate">{game.owner.username}</span>
          {liveCount > 0 && <span className="font-mono text-zinc-300">{liveCount} live</span>}
        </div>
      </div>
    </Link>
  );
}
