"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneData } from "@/types/scene";
import { createGameRuntime } from "@/engine/runtime";
import type { AvatarSkin } from "@/engine/playerRig";
import { MobileControls } from "./MobileControls";

type RuntimeRef = {
  setTouchMove: (forward: number, right: number) => void;
  setTouchJump: (pressed: boolean) => void;
  setTouchSprint: (active: boolean) => void;
  showChatBubble: (text: string) => void;
  dispose: () => void;
};

export function GameCanvas({
  sceneData,
  skin,
  chatBubble,
  onToggleMenu,
}: {
  sceneData: SceneData;
  skin: AvatarSkin;
  chatBubble?: { id: string; text: string } | null;
  onToggleMenu: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<RuntimeRef | null>(null);
  const menuRef = useRef(onToggleMenu);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  menuRef.current = onToggleMenu;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    setErrorMsg(null);
    let runtime: RuntimeRef | null = null;
    try {
      runtime = createGameRuntime(el, {
        sceneData,
        skin,
        onToggleMenu: () => menuRef.current(),
        onError: (msg) => setErrorMsg(msg),
      });
      runtimeRef.current = runtime;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
    return () => {
      runtime?.dispose();
      runtimeRef.current = null;
    };
  }, [sceneData, skin]);

  useEffect(() => {
    if (!chatBubble?.text) return;
    runtimeRef.current?.showChatBubble(chatBubble.text);
  }, [chatBubble]);

  return (
    <div className="fixed inset-0 bg-[#6cb8ff]">
      <div ref={hostRef} className="h-full w-full touch-none cursor-grab active:cursor-grabbing" />
      <MobileControls
        onMove={(f, r) => runtimeRef.current?.setTouchMove(f, r)}
        onJump={(p) => runtimeRef.current?.setTouchJump(p)}
        onSprint={(a) => runtimeRef.current?.setTouchSprint(a)}
      />
      {errorMsg && (
        <div className="fixed inset-x-4 bottom-28 z-40 mx-auto max-w-lg rounded border border-red-500/40 bg-surface-1 p-3 font-mono text-xs text-red-200">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
