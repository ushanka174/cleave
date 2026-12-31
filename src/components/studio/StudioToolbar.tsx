"use client";

import { useState } from "react";
import { useStudioStore } from "@/store/useStudioStore";

export function StudioToolbar({ gameId }: { gameId: string }) {
  const {
    title, isPlaying, isDirty, isSaving, isPublished, past, future, scene,
    togglePlay, undo, redo, setSaving, markSaved, markPublished,
  } = useStudioStore();
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSave = async (): Promise<boolean> => {
    setSaving(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/games/${gameId}/version`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sceneData: scene, label: "manual" }),
      });
      if (res.ok) {
        markSaved();
        return true;
      }
      const data = await res.json().catch(() => ({}));
      setSaving(false);
      setActionError(typeof data.error === "string" ? data.error : "Save failed.");
      return false;
    } catch {
      setSaving(false);
      setActionError("Save failed (network error).");
      return false;
    }
  };

  const handlePublish = async () => {
    const saved = await handleSave();
    if (!saved) return;
    try {
      const res = await fetch(`/api/games/${gameId}/publish`, { method: "POST" });
      if (res.ok) {
        markPublished();
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError(typeof data.error === "string" ? data.error : "Publish failed.");
      }
    } catch {
      setActionError("Publish failed (network error).");
    }
  };

  return (
    <header className="flex h-12 items-center justify-between border-b border-neutral-800 px-4">
      <div className="flex items-center gap-3">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-neutral-400">
          {isSaving ? "Saving…" : isDirty ? "Unsaved changes" : "Saved"}
        </span>
        {actionError && (
          <span role="alert" className="text-xs text-red-400">
            {actionError}
          </span>
        )}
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
        <button onClick={handleSave} disabled={isSaving} className="rounded bg-neutral-800 px-3 py-1 text-sm hover:bg-neutral-700 disabled:opacity-50">
          Save
        </button>
        <button onClick={handlePublish} disabled={isSaving} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50">
          {isPublished ? "Update Live" : "Publish"}
        </button>
      </div>
    </header>
  );
}
