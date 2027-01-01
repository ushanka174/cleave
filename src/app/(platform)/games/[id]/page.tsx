"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { formatRelativeTime } from "@/components/platform/GameCard";

interface GameDetail {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  isPublished: boolean;
  updatedAt: string;
  owner: { id: string; username: string };
}

function fileToThumbnailDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const targetW = 640;
        const targetH = 360;
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        const srcRatio = img.width / img.height;
        const dstRatio = targetW / targetH;
        let sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function GameDetailContent() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const joinFriend = sp.get("joinFriend");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [game, setGame] = useState<GameDetail | null>(null);
  const [meId, setMeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [thumbMsg, setThumbMsg] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    fetch(`/api/games/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setGame(d?.game ?? null))
      .catch(() => setGame(null))
      .finally(() => setLoading(false));

    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMeId(d?.user?.id ?? null))
      .catch(() => {});
  }, [id]);

  const handleThumbFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !game) return;

    setUploading(true);
    setThumbMsg(null);
    try {
      const dataUrl = await fileToThumbnailDataUrl(file);
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thumbnailUrl: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setThumbMsg({ text: typeof data.error === "string" ? data.error : "Upload failed.", isError: true });
      } else {
        setGame((prev) => (prev ? { ...prev, thumbnailUrl: data.game?.thumbnailUrl ?? dataUrl } : prev));
        setThumbMsg({ text: "Thumbnail updated", isError: false });
      }
    } catch (err) {
      setThumbMsg({ text: err instanceof Error ? err.message : "Upload failed.", isError: true });
    } finally {
      setUploading(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDelete = async () => {
    if (!game) return;
    setDeleting(true);
    const res = await fetch(`/api/games/${encodeURIComponent(game.id)}`, { method: "DELETE" });
    setDeleting(false);
    if (res.ok) {
      router.push("/discover");
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-12 gap-5">
        <div className="col-span-12 aspect-video max-h-[420px] animate-pulse rounded-2xl border border-surface-line bg-surface-1 lg:col-span-8" />
        <div className="col-span-12 h-64 animate-pulse rounded-2xl border border-surface-line bg-surface-1 lg:col-span-4" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-surface-line bg-surface-1 p-8 text-center">
        <p className="type-body text-zinc-200">World not found or still private.</p>
        <Link href="/discover" className="type-meta mt-3 inline-block font-medium text-accent hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  const isOwner = meId !== null && meId === game.ownerId;
  const relativeUpdated = formatRelativeTime(game.updatedAt);

  const handlePlay = () => {
    router.push(
      `/play/${encodeURIComponent(id)}${joinFriend ? `?joinFriend=${encodeURIComponent(joinFriend)}` : ""}`
    );
  };

  return (
    <div className="grid grid-cols-12 gap-5">
      {/* Wide 16:9 Hero */}
      <div className="col-span-12 space-y-2 lg:col-span-8">
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-surface-line bg-surface-1 shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
            alt={game.title}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent" />
          {isOwner && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleThumbFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="type-meta absolute bottom-3 right-3 rounded-lg border border-white/25 bg-[#0f0f14]/85 px-3 py-1.5 font-medium text-zinc-100 backdrop-blur-md transition-colors hover:border-white/50 disabled:opacity-50"
              >
                {uploading ? "Updating..." : "Change thumbnail"}
              </button>
            </>
          )}
        </div>
        {thumbMsg && (
          <p className={`type-meta ${thumbMsg.isError ? "text-red-400" : "text-emerald-400"}`}>
            {thumbMsg.text}
          </p>
        )}
      </div>

      {/* Right Landing CTA Card */}
      <div className="col-span-12 flex flex-col justify-between gap-6 rounded-2xl border border-surface-line bg-surface-1 p-5 shadow-card lg:col-span-4">
        <div>
          <span
            className={`type-meta inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium ${
              game.isPublished
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-surface-line bg-surface-2 text-zinc-300"
            }`}
          >
            {game.isPublished ? "Published" : "Draft"}
          </span>
          <h1 className="type-display mt-3 text-white">{game.title}</h1>
          <p className="type-meta mt-1 text-zinc-400">
            By{" "}
            <Link
              href={`/users/${encodeURIComponent(game.owner.username)}`}
              className="font-semibold text-zinc-100 hover:text-accent hover:underline"
            >
              {game.owner.username}
            </Link>
            {relativeUpdated ? ` · Updated ${relativeUpdated}` : ""}
          </p>
          <p className="type-body mt-4 text-zinc-300">
            {game.description || "No description yet."}
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handlePlay}
            className="type-body h-11 w-full rounded-lg bg-accent font-semibold text-zinc-950 transition-colors hover:bg-accent-hover active:scale-[0.98]"
          >
            {joinFriend ? "Join Friend" : "Play"}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="type-meta h-9 rounded-lg border border-surface-line bg-surface-2 font-medium text-zinc-100 hover:border-zinc-500"
            >
              {copied ? "Copied!" : "Share"}
            </button>
            <Link
              href={`/studio/${game.id}`}
              className="type-meta flex h-9 items-center justify-center rounded-lg border border-surface-line bg-surface-2 font-medium text-zinc-100 hover:border-zinc-500"
            >
              Edit in Studio
            </Link>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="type-meta h-8 w-full rounded-lg border border-surface-line text-zinc-400 hover:border-red-500/40 hover:text-red-300"
            >
              Delete world
            </button>
          )}
        </div>
      </div>

      {/* Metadata strip */}
      <div className="col-span-12 grid grid-cols-2 gap-4 rounded-2xl border border-surface-line bg-surface-1 p-5 sm:grid-cols-3">
        <div>
          <dt className="type-meta text-zinc-400">Status</dt>
          <dd className="type-body mt-0.5 font-semibold text-white">
            {game.isPublished ? "Public" : "Private Draft"}
          </dd>
        </div>
        <div>
          <dt className="type-meta text-zinc-400">Last Updated</dt>
          <dd className="type-body mt-0.5 font-semibold text-white">
            {new Date(game.updatedAt).toLocaleDateString()}
          </dd>
        </div>
        <div>
          <dt className="type-meta text-zinc-400">Controls</dt>
          <dd className="type-meta mt-1 font-mono text-zinc-200">
            WASD · Space · Shift · E · / · Esc
          </dd>
        </div>
      </div>

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setConfirmDelete(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-surface-line bg-surface-1 p-5 shadow-card"
          >
            <h2 className="type-body font-semibold text-white">Delete &ldquo;{game.title}&rdquo;?</h2>
            <p className="type-meta mt-2 text-zinc-300">
              This permanently removes the world and its saved versions.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="type-meta rounded-md border border-surface-line bg-surface-2 px-3 py-1.5 text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="type-meta rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GameDetailPage() {
  return (
    <Suspense fallback={<div className="type-meta text-zinc-400">Loading world...</div>}>
      <GameDetailContent />
    </Suspense>
  );
}
