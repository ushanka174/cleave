"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneData } from "@/types/scene";
import { createGameRuntime } from "@/engine/runtime";
import type { AvatarSkin } from "@/engine/playerRig";

export function GameCanvas({
  sceneData,
  skin,
  onToggleMenu,
}: {
  sceneData: SceneData;
  skin: AvatarSkin;
  onToggleMenu: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef(onToggleMenu);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  menuRef.current = onToggleMenu;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    setErrorMsg(null);
    let runtime: { dispose: () => void } | null = null;
    try {
      runtime = createGameRuntime(el, {
        sceneData,
        skin,
        onToggleMenu: () => menuRef.current(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
    return () => runtime?.dispose();
  }, [sceneData, skin]);

  return (
    <div className="fixed inset-0 bg-surface-0">
      <div ref={hostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {errorMsg && (
        <div className="fixed inset-x-4 bottom-6 z-40 mx-auto max-w-lg rounded border border-red-500/40 bg-surface-1 p-3 font-mono text-xs text-red-200">
          Runtime error: {errorMsg}
        </div>
      )}
    </div>
  );
}
