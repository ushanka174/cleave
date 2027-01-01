"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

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
        // Center-crop to 16:9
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

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="aspect-video w-full animate-pulse rounded-lg border border-surface-line bg-surface-1" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-surface-line bg-surface-1 p-8 text-center">
        <p className="text-sm text-zinc-300">World not found or still private.</p>
        <Link href="/discover" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  const isOwner = meId !== null && meId === game.ownerId;

  const handlePlay = () => {
    router.push(
      `/play/${encodeURIComponent(id)}${joinFriend ? `?joinFriend=${encodeURIComponent(joinFriend)}` : ""}`
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="grid gap-6 border-b border-surface-line pb-6 md:grid-cols-[1.5fr_1fr]">
        <div className="space-y-2">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-surface-line bg-surface-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={game.thumbnailUrl || "/assets/baseplate-thumb.jpg"}
              alt={game.title}
              className="h-full w-full object-cover"
            />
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
                  className="absolute bottom-2.5 right-2.5 rounded-md border border-white/20 bg-surface-0/85 px-2.5 py-1.5 text-xs font-medium text-zinc-100 backdrop-blur-sm transition-colors hover:border-zinc-400 hover:bg-surface-0 disabled:opacity-50"
                >
                  {uploading ? "Updating..." : "Change thumbnail"}
                </button>
              </>
            )}
          </div>
          {thumbMsg && (
            <p className={`text-xs ${thumbMsg.isError ? "text-red-400" : "text-emerald-400"}`}>
              {thumbMsg.text}
            </p>
          )}
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              {game.title}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              By <span className="font-medium text-zinc-200">{game.owner.username}</span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">
              {game.description || "No description yet."}
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={handlePlay}
              className="h-11 w-full rounded bg-zinc-100 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              {joinFriend ? "Join Friend" : "Play"}
            </button>
            <Link
              href={`/studio/${game.id}`}
              className="flex h-9 w-full items-center justify-center rounded border border-surface-line bg-surface-1 text-sm font-medium text-zinc-200 transition-colors hover:bg-surface-2"
            >
              Edit in Studio
            </Link>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-6 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-zinc-400">Status</dt>
          <dd className="mt-0.5 font-medium text-zinc-200">
            {game.isPublished ? "Published" : "Draft"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Updated</dt>
          <dd className="mt-0.5 font-mono text-xs text-zinc-200">
            {new Date(game.updatedAt).toLocaleDateString()}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Controls</dt>
          <dd className="mt-0.5 font-mono text-xs text-zinc-300">
            WASD · Space · E · / · Esc
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default function GameDetailPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-400">Loading world...</div>}>
      <GameDetailContent />
    </Suspense>
  );
}
