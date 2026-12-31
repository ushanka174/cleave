"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NewStudioGamePage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim() || "Untitled World" }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.game?.id) {
      router.push(`/studio/${data.game.id}`);
    } else {
      setError(data.error ?? "Sign in required to create a world.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-0 p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-sm space-y-4 rounded-lg border border-surface-line bg-surface-1 p-6"
      >
        <Link href="/discover" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/cleave-logo.png" alt="Cleave" className="h-6 w-6 rounded-md border border-white/10" />
          Cleave Studio
        </Link>
        <div>
          <h1 className="font-display text-lg font-semibold text-white">Create new world</h1>
          <p className="mt-0.5 text-xs text-zinc-400">Starts with a grid baseplate and spawn pad.</p>
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="World title..."
          className="h-9 w-full rounded-md border border-surface-line bg-surface-0 px-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-500"
        />
        {error && (
          <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="h-9 w-full rounded-md bg-zinc-100 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white disabled:opacity-50"
        >
          {submitting ? "Creating..." : "Create & open Studio"}
        </button>
      </form>
    </div>
  );
}
