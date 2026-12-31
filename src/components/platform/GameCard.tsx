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
      className="group block overflow-hidden rounded-lg border border-surface-line bg-surface-1 transition-colors hover:border-zinc-500"
    >
      <div className="aspect-square w-full overflow-hidden bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
          alt={game.title}
          className="h-full w-full object-cover"
        />
      </div>

      <div className="p-2.5">
        <h3 className="truncate text-sm font-semibold text-zinc-100">{game.title}</h3>
        <div className="mt-0.5 flex items-center justify-between text-xs text-zinc-400">
          <span className="truncate">{game.owner.username}</span>
          {activeCount > 0 && <span className="font-mono text-zinc-300">{activeCount} active</span>}
        </div>
      </div>
    </Link>
  );
}
