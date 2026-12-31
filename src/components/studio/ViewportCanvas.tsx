"use client";

import { useStudioStore } from "@/store/useStudioStore";

export function ViewportCanvas() {
  const { isPlaying, scene, selectedId, selectObject } = useStudioStore();
  const baseplate = scene.objects.find((o) => o.name === "Baseplate" || o.id === "baseplate");
  const spawn = scene.objects.find((o) => o.type === "spawn");
  const plateColor = typeof baseplate?.props?.color === "string" ? baseplate.props.color : "#6b7280";
  const gridColor = typeof baseplate?.props?.gridColor === "string" ? baseplate.props.gridColor : "#4b5563";

  return (
    <main
      onClick={() => selectObject(null)}
      className="relative flex flex-1 items-center justify-center overflow-hidden bg-sky-950/40"
    >
      {/* Simple gray baseplate with grid texture */}
      {baseplate && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            selectObject(baseplate.id);
          }}
          className={`relative flex h-96 w-96 items-center justify-center rounded-sm shadow-2xl transition ${
            selectedId === baseplate.id ? "ring-2 ring-sky-400" : "ring-1 ring-black/40"
          }`}
          style={{
            backgroundColor: plateColor,
            backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
            backgroundSize: "32px 32px",
            transform: "perspective(800px) rotateX(55deg) rotateZ(45deg)",
          }}
        >
          {/* SpawnLocation pad */}
          {spawn && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                selectObject(spawn.id);
              }}
              className={`flex h-12 w-12 items-center justify-center rounded-sm bg-zinc-400/90 text-[10px] font-bold text-zinc-900 shadow-md ${
                selectedId === spawn.id ? "ring-2 ring-sky-300" : "ring-1 ring-zinc-700"
              }`}
              title={spawn.name}
            >
              SPAWN
            </div>
          )}
        </div>
      )}

      <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded border border-neutral-700 bg-neutral-950/80 px-4 py-1.5 text-xs text-neutral-300">
        {isPlaying
          ? `LOCAL TEST MODE — ${scene.objects.length} objects`
          : `Baseplate view (${scene.objects.length} objects, selected: ${selectedId ?? "none"})`}
      </div>
    </main>
  );
}
