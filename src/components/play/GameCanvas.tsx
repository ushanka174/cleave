"use client";

import { useEffect, useRef } from "react";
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
  menuRef.current = onToggleMenu;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const runtime = createGameRuntime(el, {
      sceneData,
      skin,
      onToggleMenu: () => menuRef.current(),
    });
    return () => runtime.dispose();
  }, [sceneData, skin]);

  return <div ref={hostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
