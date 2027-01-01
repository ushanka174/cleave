"use client";

import Link from "next/link";
import { useState } from "react";
import { AvatarHeadIcon } from "@/components/platform/AvatarHeadIcon";
import type { AvatarSkin } from "@/engine/playerRig";

interface EscMenuPlayer {
  id: string;
  username: string;
  isGuest?: boolean;
}

interface EscMenuProps {
  open: boolean;
  onClose: () => void;
  onLeave: () => void;
  worldId: string;
  worldTitle: string;
  worldAuthor: string | null;
  localUsername: string;
  localSkin: AvatarSkin;
  players: EscMenuPlayer[];
  onTriggerEmote: (id: string) => void;
}

type Tab = "people" | "controls" | "world";

const KEYBINDS = [
  { key: "W A S D", label: "Move character" },
  { key: "Space", label: "Jump" },
  { key: "Shift", label: "Sprint" },
  { key: "I / O", label: "Zoom camera in / out" },
  { key: "E", label: "Open emote menu / interact" },
  { key: "/", label: "Focus chat" },
  { key: "Esc", label: "Open / close this menu" },
];

export function EscMenu({
  open,
  onClose,
  onLeave,
  worldId,
  worldTitle,
  worldAuthor,
  localUsername,
  localSkin,
  players,
  onTriggerEmote,
}: EscMenuProps) {
  const [tab, setTab] = useState<Tab>("people");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/games/${worldId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="In-game menu"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f14]/95 shadow-2xl"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold text-white">{worldTitle}</h2>
            <p className="text-xs text-zinc-300">
              {worldAuthor ? (
                <>
                  by{" "}
                  <Link
                    href={`/users/${encodeURIComponent(worldAuthor)}`}
                    className="font-medium text-accent hover:underline"
                  >
                    {worldAuthor}
                  </Link>
                </>
              ) : (
                "Cleave World"
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-base text-zinc-200 hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex border-b border-white/10 bg-black/25 px-3 pt-2">
          {(
            [
              { id: "people", label: `People (${players.length || 1})` },
              { id: "controls", label: "Controls & Emotes" },
              { id: "world", label: "World" },
            ] as Array<{ id: Tab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "border-accent text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="min-h-[260px] flex-1 overflow-y-auto p-5">
          {tab === "people" && (
            <ul className="space-y-2">
              {(players.length > 0 ? players : [{ id: "self", username: localUsername }]).map(
                (p) => {
                  const isSelf = p.username === localUsername;
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarHeadIcon
                          username={p.username}
                          skin={isSelf ? localSkin : undefined}
                          size="sm"
                          online
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/users/${encodeURIComponent(p.username)}`}
                            className="block truncate text-sm font-semibold text-white hover:text-accent"
                          >
                            {p.username}
                            {isSelf && (
                              <span className="ml-1.5 text-[11px] font-normal text-zinc-400">
                                (You)
                              </span>
                            )}
                          </Link>
                          <p className="text-[11px] text-zinc-400">
                            {p.isGuest ? "Guest" : "Member"} · Online
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/users/${encodeURIComponent(p.username)}`}
                        className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/10"
                      >
                        Profile
                      </Link>
                    </li>
                  );
                }
              )}
            </ul>
          )}

          {tab === "controls" && (
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Quick Emotes
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "wave", label: "Wave", sub: "/wave" },
                    { id: "dance", label: "Dance", sub: "/dance" },
                    { id: "action", label: "Action", sub: "/e" },
                  ].map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => {
                        onTriggerEmote(em.id);
                        onClose();
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-center transition-colors hover:border-accent/60 hover:bg-white/10"
                    >
                      <span className="block text-xs font-semibold text-white">{em.label}</span>
                      <span className="block font-mono text-[10px] text-zinc-400">{em.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Keybinds
                </h3>
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                  {KEYBINDS.map((kb) => (
                    <div key={kb.key} className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-xs text-zinc-200">{kb.label}</span>
                      <kbd className="rounded border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-100">
                        {kb.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "world" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Current World
                </p>
                <p className="mt-1 text-base font-bold text-white">{worldTitle}</p>
                {worldAuthor && (
                  <p className="mt-0.5 text-xs text-zinc-300">
                    Created by{" "}
                    <Link
                      href={`/users/${encodeURIComponent(worldAuthor)}`}
                      className="text-accent hover:underline"
                    >
                      {worldAuthor}
                    </Link>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10"
                >
                  {copied ? "Link copied!" : "Copy World Link"}
                </button>
                <Link
                  href={`/games/${worldId}`}
                  className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10"
                >
                  Open World Page
                </Link>
                <Link
                  href="/avatar"
                  className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10"
                >
                  Customize Avatar
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/30 px-5 py-3.5">
          <button
            type="button"
            onClick={onLeave}
            className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-200 transition-colors hover:bg-red-600 hover:text-white"
          >
            Leave World
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-accent px-6 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-accent-hover"
          >
            Resume
          </button>
        </div>
      </div>
    </div>
  );
}
