"use client";

import { useStudioStore } from "@/store/useStudioStore";

export function SceneTreePanel() {
  const { scene, selectedId, selectObject, addObject, deleteObject } = useStudioStore();

  return (
    <aside className="flex w-64 flex-col border-r border-neutral-800 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          Scene Tree
        </h2>
        <div className="flex gap-1">
          <button onClick={() => addObject("part")} className="rounded bg-neutral-800 px-1.5 py-0.5 text-xs hover:bg-neutral-700">
            + Part
          </button>
          <button onClick={() => addObject("spawn")} className="rounded bg-neutral-800 px-1.5 py-0.5 text-xs hover:bg-neutral-700">
            + Spawn
          </button>
        </div>
      </div>

      <ul className="flex-1 space-y-1 overflow-y-auto">
        {scene.objects.map((obj) => (
          <li
            key={obj.id}
            onClick={() => selectObject(obj.id)}
            className={`flex cursor-pointer items-center justify-between rounded px-2 py-1 text-sm ${
              selectedId === obj.id ? "bg-indigo-600/30 text-indigo-200" : "hover:bg-neutral-800"
            }`}
          >
            <span className="truncate">
              <span className="mr-1.5 text-xs text-neutral-500">[{obj.type}]</span>
              {obj.name}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                deleteObject(obj.id);
              }}
              className="text-xs text-neutral-500 hover:text-red-400"
            >
              ×
            </button>
          </li>
        ))}
        {scene.objects.length === 0 && (
          <li className="text-xs text-neutral-500">Empty scene. Add a Part or Spawn.</li>
        )}
      </ul>
    </aside>
  );
}
