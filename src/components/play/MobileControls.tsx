"use client";

import { useRef, useState } from "react";

interface MobileControlsProps {
  onMove: (forward: number, right: number) => void;
  onJump: (pressed: boolean) => void;
  onSprint: (active: boolean) => void;
}

const RADIUS = 44;

export function MobileControls({ onMove, onJump, onSprint }: MobileControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const jumpPointersRef = useRef<Set<number>>(new Set());
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprintOn, setSprintOn] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > RADIUS) {
      dx = (dx / dist) * RADIUS;
      dy = (dy / dist) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onMove(-dy / RADIUS, dx / RADIUS);
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const releaseJumpPointer = (pointerId: number) => {
    if (jumpPointersRef.current.delete(pointerId)) {
      onJump(jumpPointersRef.current.size > 0);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:hidden">
      {/* Virtual Joystick (isolated pointer capture for simultaneous multi-touch) */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (stickPointerIdRef.current !== null) return;
          stickPointerIdRef.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (stickPointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            resetStick();
          }
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        className="pointer-events-auto relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border border-white/25 bg-[#0f0f14]/65 shadow-card backdrop-blur-md"
      >
        <div
          className="pointer-events-none h-11 w-11 rounded-full bg-white/75"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Sprint + Jump (multi-pointer safe, zero click delay) */}
      <div className="pointer-events-auto flex items-center gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            window.dispatchEvent(new CustomEvent("cleave:emote", { detail: { id: "wave" } }));
          }}
          onTouchStart={(e) => e.stopPropagation()}
          className="flex h-11 touch-none select-none items-center justify-center rounded-full border border-white/25 bg-[#0f0f14]/75 px-3.5 text-xs font-semibold text-zinc-100 backdrop-blur-md active:bg-white/20"
        >
          Wave
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            const next = !sprintOn;
            setSprintOn(next);
            onSprint(next);
          }}
          onTouchStart={(e) => e.stopPropagation()}
          className={`flex h-12 touch-none select-none items-center justify-center rounded-full border px-4 text-xs font-semibold backdrop-blur-sm ${
            sprintOn
              ? "border-accent bg-accent/80 text-white"
              : "border-white/25 bg-[#0f0f14]/75 text-zinc-100"
          }`}
        >
          Run
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            jumpPointersRef.current.add(e.pointerId);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
            onJump(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            releaseJumpPointer(e.pointerId);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            releaseJumpPointer(e.pointerId);
          }}
          onLostPointerCapture={(e) => releaseJumpPointer(e.pointerId)}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="flex h-16 w-16 touch-none select-none items-center justify-center rounded-full border border-white/30 bg-[#0f0f14]/80 text-xs font-bold text-white shadow-card backdrop-blur-md active:bg-white/25"
        >
          Jump
        </button>
      </div>
    </div>
  );
}
