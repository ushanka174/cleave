"use client";

import { useStudioStore } from "@/store/useStudioStore";

const TYPE_COLORS: Record<string, string> = {
  part: "text-zinc-400",
  spawn: "text-emerald-400",
  light: "text-amber-300",
  script: "text-sky-400",
};

export function SceneTreePanel({ onPick }: { onPick?: () => void }) {
  const { scene, selectedId, selectObject, addObject, duplicateObject, deleteObject } =
    useStudioStore();

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-surface-line bg-surface-1 p-3">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Explorer
        </h2>
        <span className="font-mono text-[10px] text-zinc-500">{scene.objects.length}</span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-1">
        <button
          onClick={() => addObject("part")}
          className="rounded border border-surface-line bg-surface-2 px-1.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500 hover:text-white"
        >
          + Part
        </button>
        <button
          onClick={() => addObject("spawn")}
          className="rounded border border-surface-line bg-surface-2 px-1.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500 hover:text-white"
        >
          + Spawn
        </button>
        <button
          onClick={() => addObject("light")}
          className="rounded border border-surface-line bg-surface-2 px-1.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500 hover:text-white"
        >
          + Light
        </button>
      </div>

      <ul className="flex-1 space-y-0.5 overflow-y-auto pr-0.5">
        {scene.objects.map((obj) => (
          <li
            key={obj.id}
            onClick={() => {
              selectObject(obj.id);
              onPick?.();
            }}
            className={`group flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs transition-colors ${
              selectedId === obj.id
                ? "bg-zinc-100/15 text-white ring-1 ring-white/25"
                : "text-zinc-300 hover:bg-surface-2"
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <span className={`font-mono text-[10px] ${TYPE_COLORS[obj.type] ?? "text-zinc-500"}`}>
                {obj.type === "part" ? "▪" : obj.type === "spawn" ? "◉" : obj.type === "light" ? "☀" : "⌘"}
              </span>
              <span className="truncate">{obj.name}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  duplicateObject(obj.id);
                }}
                title="Duplicate"
                className="px-1 text-[10px] text-zinc-400 hover:text-white"
              >
                ⧉
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteObject(obj.id);
                }}
                title="Delete"
                className="px-1 text-xs text-zinc-400 hover:text-red-400"
              >
                ×
              </button>
            </span>
          </li>
        ))}
        {scene.objects.length === 0 && (
          <li className="px-1 py-4 text-center text-xs text-zinc-500">
            Empty world. Add a Part, Spawn, or Light.
          </li>
        )}
      </ul>
    </aside>
  );
}
