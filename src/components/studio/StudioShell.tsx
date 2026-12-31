"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStudioStore } from "@/store/useStudioStore";
import { StudioToolbar } from "./StudioToolbar";
import { SceneTreePanel } from "./SceneTreePanel";
import { ViewportCanvas } from "./ViewportCanvas";
import { PropertiesPanel } from "./PropertiesPanel";
import type { SceneData } from "@/types/scene";

export function StudioShell({ gameId }: { gameId: string }) {
  const isDirty = useStudioStore((s) => s.isDirty);
  const scene = useStudioStore((s) => s.scene);
  const loadGame = useStudioStore((s) => s.loadGame);
  const setSaving = useStudioStore((s) => s.setSaving);
  const markSaved = useStudioStore((s) => s.markSaved);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadError(null);
    fetch(`/api/games/${gameId}`)
      .then(async (r) => {
        if (!active) return;
        if (r.status === 401 || r.status === 403) {
          setLoadError("You do not have permission to edit this world.");
          return;
        }
        if (r.status === 404) {
          setLoadError("World not found.");
          return;
        }
        if (!r.ok) {
          setLoadError("Could not load this world.");
          return;
        }
        const data = await r.json();
        if (!data?.game) {
          setLoadError("World not found.");
          return;
        }
        loadGame({
          gameId: data.game.id,
          title: data.game.title,
          isPublished: data.game.isPublished,
          scene: (data.version?.sceneData as SceneData) ?? { objects: [] },
        });
      })
      .catch(() => {
        if (active) setLoadError("Could not reach the server to load this world.");
      });
    return () => {
      active = false;
    };
  }, [gameId, loadGame]);

  useEffect(() => {
    if (!isDirty || !gameId || loadError) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      setSaveError(null);
      try {
        const res = await fetch(`/api/games/${gameId}/version`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sceneData: scene, label: "autosave" }),
        });
        if (res.ok) {
          markSaved();
        } else {
          const data = await res.json().catch(() => ({}));
          setSaving(false);
          setSaveError(
            typeof data.error === "string" ? data.error : "Autosave failed."
          );
        }
      } catch {
        setSaving(false);
        setSaveError("Autosave failed (network error).");
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [isDirty, gameId, scene, loadError, setSaving, markSaved]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  if (loadError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-neutral-950 p-4 text-center text-neutral-100">
        <p className="rounded border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {loadError}
        </p>
        <Link href="/discover" className="text-sm text-sky-400 hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-neutral-100">
      <StudioToolbar gameId={gameId} />
      {saveError && (
        <div role="alert" className="border-b border-red-500/40 bg-red-500/10 px-4 py-1.5 text-xs text-red-200">
          {saveError}
        </div>
      )}
      <div className="flex flex-1 overflow-hidden">
        <SceneTreePanel />
        <ViewportCanvas />
        <PropertiesPanel />
      </div>
    </div>
  );
}
