"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { GameCanvas } from "@/components/play/GameCanvas";
import { GameChat } from "@/components/play/GameChat";
import { PlayerHud } from "@/components/play/PlayerHud";
import { ControlsHint } from "@/components/play/ControlsHint";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";
import { getOrCreateGuestIdentity, type PlayerIdentity } from "@/lib/guest";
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

const EMOTES = [
  { id: "wave", label: "Wave", cmd: "/wave" },
  { id: "dance", label: "Dance", cmd: "/dance" },
  { id: "action", label: "Accessory Action", cmd: "/e" },
] as const;

function PlayViewport() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [sceneData, setSceneData] = useState<SceneData | null>(null);
  const [worldTitle, setWorldTitle] = useState<string>("Baseplate");
  const [worldAuthor, setWorldAuthor] = useState<string | null>(null);
  const [skin, setSkin] = useState<AvatarSkin>(FALLBACK_SKIN);
  const [localIdentity, setLocalIdentity] = useState<PlayerIdentity | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [interactPrompt, setInteractPrompt] = useState<string | null>(null);
  const [chatBubble, setChatBubble] = useState<{ id: string; userId?: string; text: string } | null>(null);

  useEffect(() => {
    const guest = getOrCreateGuestIdentity();
    setLocalIdentity(guest);

    Promise.all([
      fetch(`/api/games/${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/skin").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/me").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([gameRes, skinRes, meRes]) => {
        const objs = gameRes?.version?.sceneData?.objects;
        setSceneData(Array.isArray(objs) && objs.length > 0 ? { objects: objs } : DEFAULT_BASEPLATE_SCENE);
        if (typeof gameRes?.game?.title === "string" && gameRes.game.title.trim()) {
          setWorldTitle(gameRes.game.title.trim());
        }
        if (typeof gameRes?.game?.owner?.username === "string") {
          setWorldAuthor(gameRes.game.owner.username);
        }
        if (skinRes?.skin) setSkin({ ...FALLBACK_SKIN, ...skinRes.skin });
        if (meRes?.user?.id && meRes?.user?.username) {
          setLocalIdentity({ id: meRes.user.id, username: meRes.user.username, isGuest: false });
        }
      })
      .catch(() => {
        setSceneData(DEFAULT_BASEPLATE_SCENE);
      });
  }, [id]);

  // Listen for contextual interaction prompts from world scripts / engine
  useEffect(() => {
    const onPrompt = (e: Event) => {
      const detail = (e as CustomEvent<{ label?: string } | null>).detail;
      setInteractPrompt(detail?.label ? detail.label : null);
    };
    window.addEventListener("cleave:interact-prompt", onPrompt);
    return () => window.removeEventListener("cleave:interact-prompt", onPrompt);
  }, []);

  // Keyboard shortcuts: E toggles Emote menu (when not typing), Esc closes overlays & releases pointer lock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (e.key === "Escape") {
        if (typeof document !== "undefined" && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        if (leaveConfirmOpen) {
          setLeaveConfirmOpen(false);
        } else if (emoteMenuOpen) {
          setEmoteMenuOpen(false);
        } else {
          setMenuOpen((v) => !v);
        }
        return;
      }
      if (!isTyping && (e.key === "e" || e.key === "E") && !interactPrompt) {
        setEmoteMenuOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [emoteMenuOpen, leaveConfirmOpen, interactPrompt]);

  const triggerEmote = (emoteId: string) => {
    window.dispatchEvent(new CustomEvent("cleave:emote", { detail: { id: emoteId } }));
    setEmoteMenuOpen(false);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-surface-0">
      {sceneData ? (
        <GameCanvas
          gameId={id}
          sceneData={sceneData}
          skin={skin}
          localIdentity={localIdentity}
          chatBubble={chatBubble}
          onToggleMenu={() => setMenuOpen((v) => !v)}
        />
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-zinc-300">
          Loading world...
        </div>
      )}

      {/* Top-left: Logo menu button + World identity */}
      <div className="fixed left-3 top-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Open menu (Esc)"
          title="Menu (Esc)"
          className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-white/20 bg-[#0f0f14]/88 backdrop-blur-md transition-colors hover:border-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/cleave-logo.png" alt="Cleave" className="h-6 w-6" />
        </button>

        <div className="flex h-8 max-w-[14rem] items-center gap-1.5 rounded-md border border-white/15 bg-[#0f0f14]/85 px-2.5 backdrop-blur-md">
          <span className="truncate text-xs font-semibold text-white">{worldTitle}</span>
          {worldAuthor && (
            <span className="hidden truncate text-[11px] text-zinc-300 sm:inline">
              · by {worldAuthor}
            </span>
          )}
        </div>
      </div>

      {/* Top-right: Player list + Leave button (separated from logo) */}
      <div className="fixed right-3 top-3 z-20 flex items-center gap-2">
        <PlayerHud gameId={id} inline />
        <button
          type="button"
          onClick={() => setLeaveConfirmOpen(true)}
          className="flex h-8 items-center rounded-md border border-white/15 bg-[#0f0f14]/85 px-3 text-xs font-medium text-zinc-200 backdrop-blur-md transition-colors hover:border-red-500/50 hover:bg-red-950/60 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          Leave
        </button>
      </div>

      {/* In-game Text Chat */}
      <GameChat gameId={id} onBubble={setChatBubble} />

      {/* Center-screen contextual interaction prompt */}
      {interactPrompt && (
        <div className="pointer-events-none fixed left-1/2 top-[58%] z-20 -translate-x-1/2 -translate-y-1/2">
          <div className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#0f0f14]/88 px-3.5 py-2 text-xs font-medium text-white shadow-card backdrop-blur-md">
            <kbd className="rounded border border-white/30 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
              E
            </kbd>
            <span>{interactPrompt}</span>
          </div>
        </div>
      )}

      {/* Emote quick menu (opened via E key) */}
      {emoteMenuOpen && (
        <div
          className="fixed bottom-16 left-1/2 z-30 w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-white/20 bg-[#0f0f14]/92 p-2 shadow-card backdrop-blur-md"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="mb-1.5 flex items-center justify-between px-2 py-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
              Emotes
            </span>
            <button
              type="button"
              onClick={() => setEmoteMenuOpen(false)}
              aria-label="Close emotes"
              className="text-xs text-zinc-400 hover:text-white"
            >
              ×
            </button>
          </div>
          <div className="space-y-1">
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => triggerEmote(em.id)}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10"
              >
                <span>{em.label}</span>
                <span className="font-mono text-[10px] text-zinc-400">{em.cmd}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom controls hint */}
      <ControlsHint />

      {/* Escape / Pause Menu */}
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 rounded-xl border border-surface-line bg-surface-1 p-5 shadow-card"
          >
            <h2 className="font-display text-base font-bold text-white">{worldTitle}</h2>
            <p className="mt-1 font-mono text-[11px] text-zinc-300">
              WASD Move · Space Jump · Shift Sprint · E Emotes · / Chat · Esc Menu
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="h-9 w-full rounded-md bg-accent text-sm font-semibold text-zinc-950 hover:bg-accent-hover"
              >
                Resume
              </button>
              <Link
                href="/avatar"
                className="flex h-9 w-full items-center justify-center rounded-md border border-surface-line bg-surface-2 text-sm font-medium text-zinc-100 hover:text-white"
              >
                Avatar
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setLeaveConfirmOpen(true);
                }}
                className="flex h-9 w-full items-center justify-center rounded-md border border-surface-line text-sm font-medium text-zinc-300 hover:border-red-500/50 hover:text-red-300"
              >
                Leave World
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accidental exit confirmation dialog */}
      {leaveConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLeaveConfirmOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-xl border border-surface-line bg-surface-1 p-5 shadow-card"
          >
            <h3 className="text-sm font-semibold text-white">Leave &ldquo;{worldTitle}&rdquo;?</h3>
            <p className="mt-1.5 text-xs text-zinc-300">
              You&apos;ll return to the world page and disconnect from this session.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="rounded-md border border-surface-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:text-white"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={() => router.push(`/games/${id}`)}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-surface-0 text-sm text-zinc-300">Loading world...</div>}>
      <PlayViewport />
    </Suspense>
  );
}
