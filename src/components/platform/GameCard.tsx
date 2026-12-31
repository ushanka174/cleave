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
  return (
    <Link
      href={`/games/${game.id}`}
      className="group flex flex-col overflow-hidden rounded-xl bg-[#1a1c21] transition hover:-translate-y-0.5 hover:bg-[#23262d]"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-zinc-800 via-zinc-900 to-black">
        {game.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={game.thumbnailUrl}
            alt={game.title}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl font-black text-zinc-700">
            {game.title.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>

      <div className="space-y-0.5 p-2.5">
        <h3 className="truncate text-sm font-semibold text-zinc-100">{game.title}</h3>
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span className="truncate">By {game.owner.username}</span>
          <span>{game._count?.sessions ?? 0} live</span>
        </div>
      </div>
    </Link>
  );
}
