"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { GameCanvas } from "@/components/play/GameCanvas";
import { GameChat } from "@/components/play/GameChat";
import { PlayerHud } from "@/components/play/PlayerHud";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";
import type { SceneData } from "@/types/scene";
import type { AvatarSkin } from "@/engine/playerRig";

const FALLBACK_SKIN: AvatarSkin = {
  head: "#fcd5b5",
  torso: "#dc2626",
  leftArm: "#fcd5b5",
  rightArm: "#fcd5b5",
  leftLeg: "#1e293b",
  rightLeg: "#1e293b",
  face: "smile",
  hat: "none",
  back: "none",
};

function PlayViewport() {
  const { id } = useParams<{ id: string }>();
  const [sceneData, setSceneData] = useState<SceneData | null>(null);
  const [skin, setSkin] = useState<AvatarSkin>(FALLBACK_SKIN);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatBubble, setChatBubble] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/games/${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/skin").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([gameRes, skinRes]) => {
        const objs = gameRes?.version?.sceneData?.objects;
        setSceneData(Array.isArray(objs) && objs.length > 0 ? { objects: objs } : DEFAULT_BASEPLATE_SCENE);
        if (skinRes?.skin) setSkin({ ...FALLBACK_SKIN, ...skinRes.skin });
      })
      .catch(() => {
        setSceneData(DEFAULT_BASEPLATE_SCENE);
      });
  }, [id]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-surface-0">
      {sceneData ? (
        <GameCanvas
          sceneData={sceneData}
          skin={skin}
          chatBubble={chatBubble}
          onToggleMenu={() => setMenuOpen((v) => !v)}
        />
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-zinc-400">
          Loading world...
        </div>
      )}

      {/* Minimal floating top-left controls */}
      <div className="fixed left-3 top-3 z-20 flex items-center gap-1.5">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Menu"
          className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-white/15 bg-surface-0/85 backdrop-blur-sm transition-colors hover:border-zinc-500"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/cleave-logo.png" alt="Cleave" className="h-6 w-6" />
        </button>
        <Link
          href={`/games/${id}`}
          className="flex h-8 items-center rounded-md border border-white/15 bg-surface-0/75 px-2.5 text-xs font-medium text-zinc-200 backdrop-blur-sm transition-colors hover:bg-surface-2 hover:text-white"
        >
          Leave
        </Link>
      </div>

      {/* Live Connection Dot & Expandable Player Leaderboard */}
      <PlayerHud gameId={id} />

      {/* In-game Text Chat */}
      <GameChat gameId={id} onBubble={setChatBubble} />

      {/* Minimal Escape Menu */}
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 rounded-lg border border-surface-line bg-surface-1 p-4"
          >
            <h2 className="font-display text-base font-bold text-white">Paused</h2>
            <p className="mt-1 font-mono text-[11px] text-zinc-400">
              WASD Move · Space Jump · Shift Sprint · I/O Zoom
            </p>
            <div className="mt-4 space-y-2">
              <button
                onClick={() => setMenuOpen(false)}
                className="h-9 w-full rounded bg-zinc-100 text-sm font-semibold text-zinc-950 hover:bg-white"
              >
                Resume
              </button>
              <Link
                href="/avatar"
                className="flex h-9 w-full items-center justify-center rounded border border-surface-line bg-surface-2 text-sm font-medium text-zinc-200 hover:text-white"
              >
                Avatar
              </Link>
              <Link
                href="/discover"
                className="flex h-9 w-full items-center justify-center rounded border border-surface-line text-sm font-medium text-zinc-400 hover:text-red-300"
              >
                Leave World
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-surface-0 text-sm text-zinc-400">Loading world...</div>}>
      <PlayViewport />
    </Suspense>
  );
}
