"use client";

import { useStudioStore } from "@/store/useStudioStore";
import type { Vec3 } from "@/types/scene";

const AXES = ["X", "Y", "Z"] as const;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export function PropertiesPanel() {
  const {
    scene,
    selectedId,
    updateObject,
    updateObjectProp,
    duplicateObject,
    deleteObject,
    requestFocus,
  } = useStudioStore();
  const obj = scene.objects.find((o) => o.id === selectedId);

  if (!obj) {
    return (
      <aside className="flex h-full w-72 shrink-0 flex-col justify-center border-l border-surface-line bg-surface-1 p-4 text-center text-xs text-zinc-500">
        Tap an object in the 3D viewport or Explorer to inspect and edit its properties.
      </aside>
    );
  }

  const updateVec = (field: "position" | "rotation" | "scale", idx: number, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    const next = [...obj[field]] as Vec3;
    next[idx] = field === "rotation" ? val * DEG_TO_RAD : field === "scale" ? Math.max(0.1, val) : val;
    updateObject(obj.id, { [field]: next });
  };

  return (
    <aside className="h-full w-72 shrink-0 space-y-4 overflow-y-auto border-l border-surface-line bg-surface-1 p-4 text-sm">
      <div className="flex items-center justify-between border-b border-surface-line pb-2.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          {obj.type}
        </span>
        <div className="flex gap-1">
          <button
            onClick={requestFocus}
            className="rounded border border-surface-line bg-surface-2 px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
            title="Focus Camera (F)"
          >
            Focus
          </button>
          <button
            onClick={() => duplicateObject(obj.id)}
            className="rounded border border-surface-line bg-surface-2 px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
          >
            Copy
          </button>
          <button
            onClick={() => deleteObject(obj.id)}
            className="rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-500/20"
          >
            Del
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11px] uppercase tracking-wide text-zinc-400">Name</label>
        <input
          value={obj.name}
          onChange={(e) => updateObject(obj.id, { name: e.target.value })}
          className="w-full rounded border border-surface-line bg-surface-0 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
        />
      </div>

      {(["position", "rotation", "scale"] as const).map((field) => (
        <div key={field}>
          <label className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wide text-zinc-400">
            <span>{field}</span>
            {field === "rotation" && <span className="font-mono text-[9px] text-zinc-500">deg</span>}
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {AXES.map((axis, i) => {
              const display =
                field === "rotation"
                  ? Number((obj[field][i] * RAD_TO_DEG).toFixed(1))
                  : Number(obj[field][i].toFixed(2));
              return (
                <label
                  key={axis}
                  className="flex items-center gap-1 rounded border border-surface-line bg-surface-0 px-1.5 py-1"
                >
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      i === 0 ? "text-red-400" : i === 1 ? "text-emerald-400" : "text-sky-400"
                    }`}
                  >
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={field === "rotation" ? 5 : 0.5}
                    value={display}
                    onChange={(e) => updateVec(field, i, e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs text-zinc-100 focus:outline-none"
                  />
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <div>
        <h3 className="mb-2 text-[11px] uppercase tracking-wide text-zinc-400">Appearance & Props</h3>
        <div className="space-y-2">
          {obj.type !== "script" && typeof obj.props.color !== "string" && (
            <button
              onClick={() => updateObjectProp(obj.id, "color", "#a1a1aa")}
              className="w-full rounded border border-surface-line bg-surface-2 py-1 text-[11px] text-zinc-300 hover:text-white"
            >
              + Add color
            </button>
          )}
          {Object.entries(obj.props).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-zinc-300">{k}</span>
              {typeof v === "boolean" ? (
                <input
                  type="checkbox"
                  checked={v}
                  onChange={(e) => updateObjectProp(obj.id, k, e.target.checked)}
                  className="h-4 w-4 accent-zinc-200"
                />
              ) : k === "color" && typeof v === "string" ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(v) ? v : "#a1a1aa"}
                    onChange={(e) => updateObjectProp(obj.id, k, e.target.value)}
                    className="h-6 w-7 cursor-pointer rounded border border-surface-line bg-transparent p-0"
                  />
                  <input
                    value={v}
                    onChange={(e) => updateObjectProp(obj.id, k, e.target.value)}
                    className="w-20 rounded border border-surface-line bg-surface-0 px-1.5 py-0.5 font-mono text-[11px] text-zinc-100 focus:outline-none"
                  />
                </div>
              ) : (
                <input
                  type={typeof v === "number" ? "number" : "text"}
                  step={typeof v === "number" ? 0.5 : undefined}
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
                  className="w-28 rounded border border-surface-line bg-surface-0 px-2 py-0.5 text-xs text-zinc-100 focus:outline-none"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
