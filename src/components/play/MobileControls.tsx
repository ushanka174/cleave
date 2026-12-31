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
  const pointerIdRef = useRef<number | null>(null);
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
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-5 lg:hidden">
      {/* Virtual Joystick */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/25 bg-black/30 backdrop-blur-sm"
      >
        <div
          className="h-11 w-11 rounded-full bg-white/75"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Sprint + Jump */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            const next = !sprintOn;
            setSprintOn(next);
            onSprint(next);
          }}
          className={`flex h-12 items-center justify-center rounded-full border px-4 text-xs font-semibold backdrop-blur-sm ${
            sprintOn
              ? "border-accent bg-accent/80 text-white"
              : "border-white/25 bg-black/35 text-zinc-200"
          }`}
        >
          Run
        </button>

        <button
          type="button"
          onPointerDown={() => onJump(true)}
          onPointerUp={() => onJump(false)}
          onPointerCancel={() => onJump(false)}
          onPointerLeave={() => onJump(false)}
          className="flex h-16 w-16 touch-none select-none items-center justify-center rounded-full border border-white/30 bg-black/40 text-xs font-bold text-white backdrop-blur-sm active:bg-white/30"
        >
          Jump
        </button>
      </div>
    </div>
  );
}
