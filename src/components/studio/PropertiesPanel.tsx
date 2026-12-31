"use client";

import { useStudioStore } from "@/store/useStudioStore";
import type { Vec3 } from "@/types/scene";

const AXES = ["X", "Y", "Z"] as const;

export function PropertiesPanel() {
  const { scene, selectedId, updateObject, updateObjectProp } = useStudioStore();
  const obj = scene.objects.find((o) => o.id === selectedId);

  if (!obj) {
    return (
      <aside className="w-72 border-l border-neutral-800 p-4 text-xs text-neutral-500">
        Select an object in the Scene Tree to inspect its properties.
      </aside>
    );
  }

  const updateVec = (field: "position" | "rotation" | "scale", idx: number, raw: string) => {
    const val = Number(raw);
    if (Number.isNaN(val)) return;
    const next = [...obj[field]] as Vec3;
    next[idx] = val;
    updateObject(obj.id, { [field]: next });
  };

  return (
    <aside className="w-72 space-y-4 overflow-y-auto border-l border-neutral-800 p-4 text-sm">
      <div>
        <label className="mb-1 block text-xs text-neutral-400">Name</label>
        <input
          value={obj.name}
          onChange={(e) => updateObject(obj.id, { name: e.target.value })}
          className="w-full rounded bg-neutral-900 px-2 py-1 text-sm ring-1 ring-neutral-700 focus:outline-none focus:ring-indigo-500"
        />
      </div>

      {(["position", "rotation", "scale"] as const).map((field) => (
        <div key={field}>
          <label className="mb-1 block text-xs capitalize text-neutral-400">{field}</label>
          <div className="grid grid-cols-3 gap-1.5">
            {AXES.map((axis, i) => (
              <label key={axis} className="flex items-center gap-1 rounded bg-neutral-900 px-1.5 py-1 ring-1 ring-neutral-700">
                <span className="text-[10px] text-neutral-500">{axis}</span>
                <input
                  type="number"
                  step="0.5"
                  value={obj[field][i]}
                  onChange={(e) => updateVec(field, i, e.target.value)}
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </label>
            ))}
          </div>
        </div>
      ))}

      <div>
        <h3 className="mb-1 text-xs text-neutral-400">Props</h3>
        <div className="space-y-2">
          {Object.entries(obj.props).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-neutral-300">{k}</span>
              {typeof v === "boolean" ? (
                <input
                  type="checkbox"
                  checked={v}
                  onChange={(e) => updateObjectProp(obj.id, k, e.target.checked)}
                />
              ) : (
                <input
                  value={String(v)}
                  onChange={(e) => {
                    if (typeof v === "number") {
                      const raw = e.target.value.trim();
                      if (raw === "") return;
                      const parsed = Number(raw);
                      if (!Number.isFinite(parsed)) return;
                      updateObjectProp(obj.id, k, parsed);
                    } else {
                      updateObjectProp(obj.id, k, e.target.value);
                    }
                  }}
                  className="w-32 rounded bg-neutral-900 px-2 py-0.5 ring-1 ring-neutral-700 focus:outline-none"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
