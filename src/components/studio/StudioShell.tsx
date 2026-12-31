"use client";

import { useEffect } from "react";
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

  useEffect(() => {
    fetch(`/api/games/${gameId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.game) return;
        loadGame({
          gameId: data.game.id,
          title: data.game.title,
          isPublished: data.game.isPublished,
          scene: (data.version?.sceneData as SceneData) ?? { objects: [] },
        });
      })
      .catch(() => {});
  }, [gameId, loadGame]);

  useEffect(() => {
    if (!isDirty || !gameId) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      const res = await fetch(`/api/games/${gameId}/version`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sceneData: scene, label: "autosave" }),
      });
      if (res.ok) markSaved();
      else setSaving(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [isDirty, gameId, scene, setSaving, markSaved]);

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

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-neutral-100">
      <StudioToolbar gameId={gameId} />
      <div className="flex flex-1 overflow-hidden">
        <SceneTreePanel />
        <ViewportCanvas />
        <PropertiesPanel />
      </div>
    </div>
  );
}
