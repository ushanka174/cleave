"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

export interface GameCardData {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
  updatedAt?: string;
  owner: { id?: string; username: string };
  _count?: { sessions: number };
}

export function formatRelativeTime(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

interface GameCardProps {
  game: GameCardData;
  currentUserId?: string | null;
  onDeleted?: (id: string) => void;
}

export function GameCard({ game, currentUserId, onDeleted }: GameCardProps) {
  const router = useRouter();
  const activeCount = game._count?.sessions ?? 0;
  const relativeTime = formatRelativeTime(game.updatedAt);
  const isOwner = Boolean(currentUserId && game.owner.id && currentUserId === game.owner.id);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/games/${game.id}`);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setMenuOpen(false);
      }, 1200);
    } catch {
      setMenuOpen(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(game.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      setConfirmDelete(false);
      setMenuOpen(false);
      onDeleted?.(game.id);
    } catch {
      setDeleteError("Could not delete world. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="group relative col-span-12 rounded-xl border border-surface-line bg-surface-1 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 focus-within:border-accent/60 sm:col-span-6 lg:col-span-4 xl:col-span-3">
      <Link
        href={`/games/${game.id}`}
        className="block overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
            alt={game.title}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
          {activeCount > 0 && (
            <span className="type-meta absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-surface-0/90 px-2.5 py-0.5 text-zinc-100 backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              {activeCount} live
            </span>
          )}
        </div>

        <div className="border-t border-surface-line/80 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-body truncate font-semibold text-zinc-100 transition-colors group-hover:text-white">
              {game.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push(`/users/${encodeURIComponent(game.owner.username)}`);
            }}
            className="type-meta mt-0.5 block max-w-full truncate text-left text-zinc-300 hover:text-accent hover:underline"
          >
            {game.owner.username}
          </button>
          <p className="type-meta mt-1.5 truncate text-zinc-400">
            {relativeTime ? `Updated ${relativeTime}` : "Published"} · {activeCount}{" "}
            {activeCount === 1 ? "session" : "sessions"}
          </p>
        </div>
      </Link>

      {/* Hover / focus-revealed action menu */}
      <div className="absolute right-2.5 top-2.5 z-10">
        <button
          type="button"
          aria-label={`Actions for ${game.title}`}
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          className={`flex h-7 w-7 items-center justify-center rounded-md border border-surface-line bg-surface-0/90 text-zinc-100 backdrop-blur-md transition-opacity hover:border-zinc-400 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          }`}
        >
          <span aria-hidden="true" className="text-sm leading-none">
            ⋯
          </span>
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="mt-1.5 w-36 overflow-hidden rounded-lg border border-surface-line bg-surface-1 py-1 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <Link
              href={`/play/${game.id}`}
              role="menuitem"
              className="type-meta block px-3 py-1.5 text-zinc-100 hover:bg-surface-2"
            >
              Play
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={handleShare}
              className="type-meta block w-full px-3 py-1.5 text-left text-zinc-100 hover:bg-surface-2"
            >
              {copied ? "Link copied!" : "Share"}
            </button>
            {isOwner && (
              <>
                <Link
                  href={`/studio/${game.id}`}
                  role="menuitem"
                  className="type-meta block px-3 py-1.5 text-zinc-100 hover:bg-surface-2"
                >
                  Edit in Studio
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDelete(true);
                  }}
                  className="type-meta block w-full px-3 py-1.5 text-left text-red-400 hover:bg-surface-2"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Destructive delete confirmation dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`delete-title-${game.id}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => !deleting && setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-surface-line bg-surface-1 p-5 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id={`delete-title-${game.id}`} className="type-body font-semibold text-white">
              Delete &ldquo;{game.title}&rdquo;?
            </h4>
            <p className="type-meta mt-2 text-zinc-300">
              This permanently removes the world and its saved versions. This cannot be undone.
            </p>
            {deleteError && <p className="type-meta mt-2 text-red-400">{deleteError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="type-meta rounded-md border border-surface-line bg-surface-2 px-3 py-1.5 font-medium text-zinc-200 hover:text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="type-meta rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete world"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
