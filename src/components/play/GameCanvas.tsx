"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneData } from "@/types/scene";
import {
  createGameRuntime,
  type PlayerTransformPayload,
  type RemotePlayerState,
} from "@/engine/runtime";
import type { AvatarSkin } from "@/engine/playerRig";
import { getSupabaseBrowser } from "@/lib/supabase-client";
import { acquireRoomClient, getRoomWsBaseUrl, releaseRoomClient } from "@/lib/room-client";
import type { PlayerIdentity } from "@/lib/guest";
import { MobileControls } from "./MobileControls";
import { ControlsHint } from "./ControlsHint";

type RuntimeRef = {
  setTouchMove: (forward: number, right: number) => void;
  setTouchJump: (pressed: boolean) => void;
  setTouchSprint: (active: boolean) => void;
  showChatBubble: (text: string, userId?: string) => void;
  upsertRemotePlayer: (state: RemotePlayerState) => void;
  removeRemotePlayer: (id: string) => void;
  setLocalPlayerId: (id: string) => void;
  dispose: () => void;
};

export function GameCanvas({
  gameId,
  sceneData,
  skin,
  localIdentity,
  chatBubble,
  onToggleMenu,
}: {
  gameId: string;
  sceneData: SceneData;
  skin: AvatarSkin;
  localIdentity: PlayerIdentity | null;
  chatBubble?: { id: string; userId?: string; text: string } | null;
  onToggleMenu: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<RuntimeRef | null>(null);
  const menuRef = useRef(onToggleMenu);
  const syncChannelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowser>>["channel"]> | null>(null);
  const roomClientRef = useRef<ReturnType<typeof acquireRoomClient>>(null);
  const syncReadyRef = useRef(false);
  const identityRef = useRef<PlayerIdentity | null>(localIdentity);
  const skinRef = useRef<AvatarSkin>(skin);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  menuRef.current = onToggleMenu;
  identityRef.current = localIdentity;
  skinRef.current = skin;

  // Create and manage the 3D game runtime
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    setErrorMsg(null);
    let runtime: RuntimeRef | null = null;
    try {
      runtime = createGameRuntime(el, {
        sceneData,
        skin,
        localPlayerId: localIdentity?.id,
        onLocalTransform: (state: PlayerTransformPayload) => {
          const me = identityRef.current;
          if (!me?.id) return;
          const payload: RemotePlayerState = {
            ...state,
            id: me.id,
            username: me.username,
            skin: skinRef.current,
          };

          // Prefer Cloudflare Durable Object WebSocket when configured
          const room = roomClientRef.current;
          if (room) {
            room.sendState(payload);
            return;
          }

          // Fallback: Supabase Realtime broadcast
          const ch = syncChannelRef.current;
          if (!ch || !syncReadyRef.current) return;
          void ch.send({
            type: "broadcast",
            event: "player:state",
            payload,
          });
        },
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
    if (localIdentity?.id) {
      runtimeRef.current?.setLocalPlayerId(localIdentity.id);
    }
  }, [localIdentity?.id]);

  // Multiplayer sync: Cloudflare Durable Object WebSocket (preferred) or Supabase Realtime (fallback)
  useEffect(() => {
    if (!localIdentity?.id) return;
    const myId = localIdentity.id;

    const applyRemote = (p: Partial<RemotePlayerState>) => {
      if (
        !p ||
        typeof p.id !== "string" ||
        p.id === myId ||
        typeof p.x !== "number" ||
        typeof p.y !== "number" ||
        typeof p.z !== "number" ||
        typeof p.yaw !== "number"
      ) {
        return;
      }
      runtimeRef.current?.upsertRemotePlayer({
        id: p.id,
        username: typeof p.username === "string" ? p.username : "Player",
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        vy: typeof p.vy === "number" ? p.vy : 0,
        speed: typeof p.speed === "number" ? p.speed : 0,
        grounded: p.grounded !== false,
        skin: p.skin,
      });
    };

    if (getRoomWsBaseUrl()) {
      const client = acquireRoomClient(gameId, myId, localIdentity.username);
      roomClientRef.current = client;
      const unsub = client?.subscribe((msg) => {
        if (msg.type === "room:snapshot" && Array.isArray(msg.players)) {
          for (const p of msg.players) applyRemote(p as Partial<RemotePlayerState>);
        } else if (msg.type === "player:join" && msg.player) {
          applyRemote(msg.player as Partial<RemotePlayerState>);
        } else if (msg.type === "player:state") {
          applyRemote(msg as Partial<RemotePlayerState>);
        } else if (msg.type === "player:leave" && typeof msg.id === "string" && msg.id !== myId) {
          runtimeRef.current?.removeRemotePlayer(msg.id);
        }
      });

      return () => {
        unsub?.();
        roomClientRef.current = null;
        releaseRoomClient(gameId, myId);
      };
    }

    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const channel = supabase.channel(`sync:${gameId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "player:state" }, ({ payload }) => {
        applyRemote(payload as Partial<RemotePlayerState>);
      })
      .on("broadcast", { event: "player:leave" }, ({ payload }) => {
        const id = (payload as { id?: unknown })?.id;
        if (typeof id === "string" && id !== myId) {
          runtimeRef.current?.removeRemotePlayer(id);
        }
      })
      .subscribe((status) => {
        syncReadyRef.current = status === "SUBSCRIBED";
      });

    syncChannelRef.current = channel;

    const handleBeforeUnload = () => {
      if (syncReadyRef.current) {
        void channel.send({
          type: "broadcast",
          event: "player:leave",
          payload: { id: myId },
        });
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (syncReadyRef.current) {
        void channel.send({
          type: "broadcast",
          event: "player:leave",
          payload: { id: myId },
        });
      }
      syncReadyRef.current = false;
      syncChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [gameId, localIdentity?.id, localIdentity?.username]);

  // Display overhead chat bubbles for BOTH local and remote players
  useEffect(() => {
    if (!chatBubble?.text) return;
    runtimeRef.current?.showChatBubble(chatBubble.text, chatBubble.userId);
  }, [chatBubble]);

  return (
    <div className="fixed inset-0 bg-[#6cb8ff]">
      <div ref={hostRef} onContextMenu={(e) => e.preventDefault()} className="h-full w-full select-none touch-none cursor-grab active:cursor-grabbing" />
      <ControlsHint />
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
