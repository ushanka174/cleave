"use client";

import { useStudioStore } from "@/store/useStudioStore";

export function StudioToolbar({ gameId }: { gameId: string }) {
  const {
    title, isPlaying, isDirty, isSaving, isPublished, past, future, scene,
    togglePlay, undo, redo, setSaving, markSaved, markPublished,
  } = useStudioStore();

  const handleSave = async () => {
    setSaving(true);
    const res = await fetch(`/api/games/${gameId}/version`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sceneData: scene, label: "manual" }),
    });
    if (res.ok) markSaved();
    else setSaving(false);
  };

  const handlePublish = async () => {
    await handleSave();
    const res = await fetch(`/api/games/${gameId}/publish`, { method: "POST" });
    if (res.ok) markPublished();
  };

  return (
    <header className="flex h-12 items-center justify-between border-b border-neutral-800 px-4">
      <div className="flex items-center gap-3">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-neutral-400">
          {isSaving ? "Saving…" : isDirty ? "Unsaved changes" : "Saved"}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={undo} disabled={past.length === 0} className="rounded px-2 py-1 text-sm hover:bg-neutral-800 disabled:opacity-40">
          Undo
        </button>
        <button onClick={redo} disabled={future.length === 0} className="rounded px-2 py-1 text-sm hover:bg-neutral-800 disabled:opacity-40">
          Redo
        </button>
        <button onClick={togglePlay} className="rounded bg-emerald-600 px-3 py-1 text-sm font-medium hover:bg-emerald-500">
          {isPlaying ? "Stop" : "Play"}
        </button>
        <button onClick={handleSave} disabled={isSaving} className="rounded bg-neutral-800 px-3 py-1 text-sm hover:bg-neutral-700">
          Save
        </button>
        <button onClick={handlePublish} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium hover:bg-indigo-500">
          {isPublished ? "Update Live" : "Publish"}
        </button>
      </div>
    </header>
  );
}
