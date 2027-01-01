"use client";

import { useEffect, useState } from "react";

export function ControlsHint() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const hide = () => setVisible(false);
    const timer = setTimeout(hide, 10_000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Keyboard controls"
      className="fixed bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-[#0f0f14]/88 px-4 py-1.5 font-mono text-[11px] text-zinc-100 shadow-card backdrop-blur-md sm:flex"
    >
      <span>WASD move</span>
      <span className="text-zinc-500">·</span>
      <span>Space jump</span>
      <span className="text-zinc-500">·</span>
      <span>Shift sprint</span>
      <span className="text-zinc-500">·</span>
      <span>E emotes</span>
      <span className="text-zinc-500">·</span>
      <span>/ chat</span>
      <span className="text-zinc-500">·</span>
      <span>Esc menu</span>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Hide controls"
        title="Hide controls"
        className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        ×
      </button>
    </div>
  );
}
