"use client";

import type { UiAnchor, UiNode } from "@/types/scene";

const ANCHOR_CLASSES: Record<UiAnchor, string> = {
  "top-left": "left-3 top-20 items-start",
  "top-center": "left-1/2 top-4 -translate-x-1/2 items-center",
  "top-right": "right-3 top-14 items-end",
  "bottom-left": "bottom-4 left-3 items-start",
  "bottom-center": "bottom-16 left-1/2 -translate-x-1/2 items-center",
  "bottom-right": "bottom-4 right-3 items-end",
};

function interpolate(template: string, vars: Record<string, string | number | boolean>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : "0"
  );
}

export function CustomHudOverlay({
  nodes,
  vars,
  toast,
  onEvent,
}: {
  nodes: UiNode[];
  vars: Record<string, string | number | boolean>;
  toast?: string | null;
  onEvent?: (eventName: string) => void;
}) {
  if ((!nodes || nodes.length === 0) && !toast) return null;

  const grouped = new Map<UiAnchor, UiNode[]>();
  for (const n of nodes ?? []) {
    const list = grouped.get(n.anchor) ?? [];
    list.push(n);
    grouped.set(n.anchor, list);
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {Array.from(grouped.entries()).map(([anchor, list]) => (
        <div
          key={anchor}
          className={`absolute flex flex-col gap-2 ${ANCHOR_CLASSES[anchor]}`}
        >
          {list.map((node) => {
            const label = interpolate(node.label || "", vars);
            const rawVal = interpolate(node.value ?? "0", vars);
            const color = node.color || "#e4e4e7";

            if (node.type === "button") {
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => node.event && onEvent?.(node.event)}
                  className="pointer-events-auto rounded-md border border-white/20 bg-surface-0/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-surface-2"
                  style={{ borderColor: color }}
                >
                  {label || "Button"}
                </button>
              );
            }

            if (node.type === "bar") {
              const pct = Math.max(0, Math.min(100, Number(rawVal) || 0));
              return (
                <div
                  key={node.id}
                  className="w-44 rounded-md border border-white/15 bg-surface-0/80 p-2 backdrop-blur-sm"
                >
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-200">
                    <span>{label}</span>
                    <span className="font-mono">{Math.round(pct)}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            }

            if (node.type === "panel") {
              return (
                <div
                  key={node.id}
                  className="rounded-md border border-white/15 bg-surface-0/80 px-3 py-2 text-xs text-zinc-200 backdrop-blur-sm"
                >
                  <p className="font-semibold text-white">{label}</p>
                  {node.value && <p className="mt-0.5 font-mono text-zinc-300">{rawVal}</p>}
                </div>
              );
            }

            return (
              <div
                key={node.id}
                className="rounded-md border border-white/10 bg-surface-0/75 px-2.5 py-1 font-mono text-xs font-medium backdrop-blur-sm"
                style={{ color }}
              >
                {label}
              </div>
            );
          })}
        </div>
      ))}

      {toast && (
        <div className="fixed left-1/2 top-16 -translate-x-1/2 rounded-full border border-white/20 bg-surface-0/90 px-4 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
