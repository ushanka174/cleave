"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStudioStore } from "@/store/useStudioStore";
import { StudioToolbar } from "./StudioToolbar";
import { SceneTreePanel } from "./SceneTreePanel";
import { ViewportCanvas } from "./ViewportCanvas";
import { PropertiesPanel } from "./PropertiesPanel";
import { LogicUiDrawer } from "./LogicUiDrawer";
import { CustomHudOverlay } from "@/components/play/CustomHudOverlay";
import { startSandboxedScript, type ScriptRunnerHandle } from "@/engine/scriptSandbox";
import type { SceneData } from "@/types/scene";

export function StudioShell({ gameId }: { gameId: string }) {
  const isDirty = useStudioStore((s) => s.isDirty);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const scene = useStudioStore((s) => s.scene);
  const selectedId = useStudioStore((s) => s.selectedId);
  const loadGame = useStudioStore((s) => s.loadGame);
  const setSaving = useStudioStore((s) => s.setSaving);
  const markSaved = useStudioStore((s) => s.markSaved);
  const setTransformMode = useStudioStore((s) => s.setTransformMode);
  const duplicateObject = useStudioStore((s) => s.duplicateObject);
  const deleteObject = useStudioStore((s) => s.deleteObject);
  const requestFocus = useStudioStore((s) => s.requestFocus);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"none" | "tree" | "props">("none");
  const [scriptLogs, setScriptLogs] = useState<string[]>([]);
  const [hudVars, setHudVars] = useState<Record<string, string | number | boolean>>({});
  const [hudToast, setHudToast] = useState<string | null>(null);
  const [runners, setRunners] = useState<ScriptRunnerHandle[]>([]);
  const updateObject = useStudioStore((s) => s.updateObject);

  // Start sandboxed scripts automatically in Studio Play mode and stop cleanly on Stop
  useEffect(() => {
    if (!isPlaying) {
      setHudVars({});
      setHudToast(null);
      return;
    }
    const activeRunners: ScriptRunnerHandle[] = [];
    const scripts = scene.objects.filter((o) => o.type === "script");
    for (const scr of scripts) {
      const code = typeof scr.props.code === "string" ? scr.props.code : "";
      if (!code.trim()) continue;
      const handle = startSandboxedScript(code, {
        log: (msg) => setScriptLogs((prev) => [...prev.slice(-99), `[${scr.name}] ${msg}`]),
        toast: (msg) => {
          setHudToast(msg);
          setTimeout(() => setHudToast((cur) => (cur === msg ? null : cur)), 2500);
        },
        setVar: (key, value) => setHudVars((prev) => ({ ...prev, [key]: value })),
        setObjectPosition: (id, pos) => updateObject(id, { position: pos }, true),
      });
      activeRunners.push(handle);
    }
    setRunners(activeRunners);
    return () => {
      for (const r of activeRunners) r.stop();
      setRunners([]);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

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
    if (!isDirty || !gameId || loadError || isPlaying) return;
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
          setSaveError(typeof data.error === "string" ? data.error : "Autosave failed.");
        }
      } catch {
        setSaving(false);
        setSaveError("Autosave failed (network error).");
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [isDirty, isPlaying, gameId, scene, loadError, setSaving, markSaved]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === "z" && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
          e.preventDefault();
          redo();
        } else if (e.key.toLowerCase() === "d" && selectedId && !inInput) {
          e.preventDefault();
          duplicateObject(selectedId);
        }
        return;
      }
      if (inInput || isPlaying) return;
      if (e.key === "1") setTransformMode("select");
      else if (e.key === "2") setTransformMode("translate");
      else if (e.key === "3") setTransformMode("rotate");
      else if (e.key === "4") setTransformMode("scale");
      else if (e.key.toLowerCase() === "f" && selectedId) requestFocus();
      else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteObject(selectedId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, selectedId, isPlaying, setTransformMode, duplicateObject, deleteObject, requestFocus]);

  if (loadError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-surface-0 p-4 text-center text-zinc-100">
        <p className="rounded border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {loadError}
        </p>
        <Link href="/discover" className="text-sm text-zinc-300 underline hover:text-white">
          Back to Discover
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-surface-0 text-zinc-100">
      <StudioToolbar
        gameId={gameId}
        onToggleExplorer={() => setMobilePanel((p) => (p === "tree" ? "none" : "tree"))}
        onToggleProps={() => setMobilePanel((p) => (p === "props" ? "none" : "props"))}
      />
      {saveError && (
        <div role="alert" className="border-b border-red-500/40 bg-red-500/10 px-4 py-1.5 text-xs text-red-200">
          {saveError}
        </div>
      )}
      <div className="relative flex flex-1 overflow-hidden">
        {!isPlaying && (
          <div className="hidden h-full lg:block">
            <SceneTreePanel />
          </div>
        )}
        <ViewportCanvas />
        {!isPlaying && (
          <div className="hidden h-full lg:block">
            <PropertiesPanel />
          </div>
        )}

        {/* Mobile Overlay Drawers */}
        {!isPlaying && mobilePanel === "tree" && (
          <div className="absolute inset-y-0 left-0 z-30 shadow-2xl lg:hidden">
            <SceneTreePanel onPick={() => setMobilePanel("none")} />
          </div>
        )}
        {!isPlaying && mobilePanel === "props" && (
          <div className="absolute inset-y-0 right-0 z-30 shadow-2xl lg:hidden">
            <PropertiesPanel />
          </div>
        )}
        {isPlaying && (
          <CustomHudOverlay
            nodes={scene.uiNodes ?? []}
            vars={hudVars}
            toast={hudToast}
            onEvent={(ev) => runners.forEach((r) => r.sendEvent(ev))}
          />
        )}
      </div>
      {!isPlaying && (
        <LogicUiDrawer logs={scriptLogs} onClearLogs={() => setScriptLogs([])} />
      )}
    </div>
  );
}
