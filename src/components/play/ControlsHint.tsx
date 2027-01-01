"use client";

import { useEffect, useState } from "react";

export function ControlsHint() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const hide = () => setVisible(false);
    const timer = setTimeout(hide, 12_000);
    window.addEventListener("keydown", hide, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", hide);
    };
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => setVisible(false)}
      className="fixed bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-surface-0/80 px-3.5 py-1.5 font-mono text-[11px] text-zinc-200 backdrop-blur-sm transition-opacity hover:border-zinc-500 sm:flex"
      title="Click to dismiss"
    >
      <span>WASD move</span>
      <span className="text-zinc-500">·</span>
      <span>Space jump</span>
      <span className="text-zinc-500">·</span>
      <span>Shift sprint</span>
      <span className="text-zinc-500">·</span>
      <span>E emote</span>
      <span className="text-zinc-500">·</span>
      <span>/ chat</span>
      <span className="ml-1 text-zinc-400">×</span>
    </button>
  );
}
