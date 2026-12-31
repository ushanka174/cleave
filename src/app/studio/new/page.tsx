"use client";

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
      body: JSON.stringify({ title: title.trim() || "Untitled Game" }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.game?.id) {
      router.push(`/studio/${data.game.id}`);
    } else {
      setError(data.error ?? "Sign in required to create a game.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#121316] p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-md space-y-4 rounded-2xl bg-[#1a1c21] p-6 ring-1 ring-[#2e323b]"
      >
        <h1 className="text-xl font-bold text-white">Create New Experience</h1>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Experience title..."
          className="w-full rounded-lg bg-[#121316] px-3 py-2 text-sm text-zinc-100 ring-1 ring-[#2e323b] focus:outline-none focus:ring-indigo-500"
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitting ? "Creating..." : "Create & Open Studio"}
        </button>
      </form>
    </div>
  );
}
