"use client";

import { useState } from "react";
import Link from "next/link";
import { useStudioStore, type TransformMode } from "@/store/useStudioStore";

const MODES: Array<{ id: TransformMode; label: string; keyHint: string }> = [
  { id: "select", label: "Select", keyHint: "1" },
  { id: "translate", label: "Move", keyHint: "2" },
  { id: "rotate", label: "Rotate", keyHint: "3" },
  { id: "scale", label: "Scale", keyHint: "4" },
];

const SNAPS = [0, 0.5, 1, 2, 4];

export function StudioToolbar({
  gameId,
  onToggleExplorer,
  onToggleProps,
}: {
  gameId: string;
  onToggleExplorer?: () => void;
  onToggleProps?: () => void;
}) {
  const {
    title,
    isPlaying,
    isDirty,
    isSaving,
    isPublished,
    transformMode,
    snapSize,
    showGrid,
    past,
    future,
    scene,
    setTransformMode,
    setSnapSize,
    toggleGrid,
    togglePlay,
    undo,
    redo,
    setSaving,
    markSaved,
    markPublished,
  } = useStudioStore();
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCopyLink, setShowCopyLink] = useState(false);

  const flashNotice = (msg: string, withCopy = false) => {
    setNotice(msg);
    setShowCopyLink(withCopy);
    setTimeout(() => {
      setNotice(null);
      setShowCopyLink(false);
    }, 4000);
  };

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
        flashNotice("Saved");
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
        flashNotice("Published!", true);
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError(typeof data.error === "string" ? data.error : "Publish failed.");
      }
    } catch {
      setActionError("Publish failed (network error).");
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto border-b border-surface-line bg-surface-1 px-3">
      <div className="flex shrink-0 items-center gap-2 pr-2">
        <Link
          href={`/games/${gameId}`}
          className="flex h-7 w-7 items-center justify-center overflow-hidden rounded border border-surface-line bg-surface-0"
          title="Back to world page"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/cleave-logo.png" alt="Cleave" className="h-5 w-5" />
        </Link>
        <span className="max-w-[120px] truncate text-xs font-semibold text-white">{title}</span>
        <span
          className={`h-2 w-2 rounded-full ${
            isSaving ? "bg-amber-400" : isDirty ? "bg-zinc-400" : "bg-emerald-400"
          }`}
          title={isSaving ? "Saving…" : isDirty ? "Unsaved changes" : "Saved"}
        />
        {actionError && (
          <span role="alert" className="text-[11px] text-red-400">
            {actionError}
          </span>
        )}
        {!actionError && notice && (
          <span role="status" className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
            {notice}
            {showCopyLink && (
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/play/${gameId}`;
                  void navigator.clipboard?.writeText(url);
                  setNotice("Link copied");
                }}
                className="rounded border border-emerald-500/40 px-1.5 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/20"
              >
                Copy link
              </button>
            )}
          </span>
        )}
      </div>

      {/* Transform Tools */}
      {!isPlaying && (
        <div className="flex shrink-0 items-center gap-1 border-l border-surface-line pl-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setTransformMode(m.id)}
              title={`${m.label} (${m.keyHint})`}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                transformMode === m.id
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-300 hover:bg-surface-2 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
          <select
            value={snapSize}
            onChange={(e) => setSnapSize(Number(e.target.value))}
            aria-label="Grid snap"
            className="ml-1 rounded border border-surface-line bg-surface-0 px-1.5 py-1 font-mono text-[10px] text-zinc-200 focus:outline-none"
          >
            {SNAPS.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? "No snap" : `${s} stud`}
              </option>
            ))}
          </select>
          <button
            onClick={toggleGrid}
            className={`rounded border px-2 py-1 text-[11px] ${
              showGrid
                ? "border-zinc-500 bg-surface-2 text-white"
                : "border-surface-line text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Grid
          </button>
        </div>
      )}

      {/* Mobile Drawer Toggles */}
      {!isPlaying && (
        <div className="flex shrink-0 items-center gap-1 border-l border-surface-line pl-2 lg:hidden">
          <button
            onClick={onToggleExplorer}
            className="rounded border border-surface-line bg-surface-2 px-2 py-1 text-[11px] text-zinc-200"
          >
            Tree
          </button>
          <button
            onClick={onToggleProps}
            className="rounded border border-surface-line bg-surface-2 px-2 py-1 text-[11px] text-zinc-200"
          >
            Props
          </button>
        </div>
      )}

      {/* Right actions */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 border-l border-surface-line pl-2">
        <button
          onClick={undo}
          disabled={past.length === 0 || isPlaying}
          className="rounded px-2 py-1 text-[11px] text-zinc-300 hover:bg-surface-2 disabled:opacity-35"
        >
          Undo
        </button>
        <button
          onClick={redo}
          disabled={future.length === 0 || isPlaying}
          className="rounded px-2 py-1 text-[11px] text-zinc-300 hover:bg-surface-2 disabled:opacity-35"
        >
          Redo
        </button>
        <button
          onClick={togglePlay}
          className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
            isPlaying
              ? "bg-red-500/90 text-white hover:bg-red-500"
              : "bg-emerald-600 text-white hover:bg-emerald-500"
          }`}
        >
          {isPlaying ? "Stop" : "Play"}
        </button>
        <button
          onClick={handleSave}
          disabled={isSaving || isPlaying}
          className="rounded border border-surface-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-40"
        >
          Save
        </button>
        <button
          onClick={handlePublish}
          disabled={isSaving || isPlaying}
          className="rounded bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
        >
          {isPublished ? "Update" : "Publish"}
        </button>
      </div>
    </header>
  );
}
