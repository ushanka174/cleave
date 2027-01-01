"use client";

import { useState } from "react";
import { useStudioStore } from "@/store/useStudioStore";
import type { UiAnchor } from "@/types/scene";

const ANCHORS: UiAnchor[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

const STARTER_SCRIPT = `// Sandboxed script (no DOM or network access)
let score = 0;
api.setVar("score", score);
api.setVar("energy", 80);
api.log("Script started!");

api.onEvent("add_score", () => {
  score += 1;
  api.setVar("score", score);
  api.toast("Score: " + score);
});
`;

export function LogicUiDrawer({ logs, onClearLogs }: { logs: string[]; onClearLogs: () => void }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"logic" | "ui" | "output">("logic");

  const scene = useStudioStore((s) => s.scene);
  const addObject = useStudioStore((s) => s.addObject);
  const updateObjectProp = useStudioStore((s) => s.updateObjectProp);
  const deleteObject = useStudioStore((s) => s.deleteObject);
  const addUiNode = useStudioStore((s) => s.addUiNode);
  const updateUiNode = useStudioStore((s) => s.updateUiNode);
  const deleteUiNode = useStudioStore((s) => s.deleteUiNode);

  const scripts = scene.objects.filter((o) => o.type === "script");
  const uiNodes = scene.uiNodes ?? [];

  const handleAddScript = () => {
    addObject("script");
    setTab("logic");
    setOpen(true);
  };

  return (
    <div className="shrink-0 border-t border-surface-line bg-surface-1">
      <div className="flex h-8 items-center justify-between px-3 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => { setTab("logic"); setOpen((o) => (tab === "logic" ? !o : true)); }}
            className={`rounded px-2 py-0.5 font-medium ${open && tab === "logic" ? "bg-surface-2 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            Scripts ({scripts.length})
          </button>
          <button
            type="button"
            onClick={() => { setTab("ui"); setOpen((o) => (tab === "ui" ? !o : true)); }}
            className={`rounded px-2 py-0.5 font-medium ${open && tab === "ui" ? "bg-surface-2 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            Custom UI ({uiNodes.length})
          </button>
          <button
            type="button"
            onClick={() => { setTab("output"); setOpen((o) => (tab === "output" ? !o : true)); }}
            className={`rounded px-2 py-0.5 font-medium ${open && tab === "output" ? "bg-surface-2 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            Output ({logs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-zinc-400 hover:text-white"
        >
          {open ? "Collapse" : "Expand"}
        </button>
      </div>

      {open && (
        <div className="max-h-56 overflow-y-auto border-t border-surface-line bg-surface-0 p-3 text-xs">
          {tab === "logic" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-zinc-400">Add sandboxed JS scripts using <code>api.setVar</code>, <code>api.toast</code>, <code>api.movePart</code>, and <code>api.onEvent</code>.</p>
                <button
                  type="button"
                  onClick={handleAddScript}
                  className="shrink-0 rounded bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-white"
                >
                  + Script
                </button>
              </div>
              {scripts.map((scr) => {
                const code = typeof scr.props.code === "string" ? scr.props.code : STARTER_SCRIPT;
                return (
                  <div key={scr.id} className="space-y-1.5 rounded border border-surface-line bg-surface-1 p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold text-zinc-200">{scr.name}</span>
                      <button
                        type="button"
                        onClick={() => deleteObject(scr.id)}
                        className="text-[11px] text-zinc-400 hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      value={code}
                      onChange={(e) => updateObjectProp(scr.id, "code", e.target.value)}
                      rows={5}
                      spellCheck={false}
                      className="w-full rounded border border-surface-line bg-surface-0 p-2 font-mono text-[11px] text-zinc-100 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {tab === "ui" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-zinc-400">Add widget:</span>
                {(["text", "button", "bar", "panel"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => addUiNode(t)}
                    className="rounded border border-surface-line bg-surface-1 px-2.5 py-1 text-[11px] font-medium capitalize text-zinc-200 hover:border-zinc-500 hover:text-white"
                  >
                    + {t}
                  </button>
                ))}
              </div>
              {uiNodes.length === 0 ? (
                <p className="text-zinc-400">No custom UI widgets yet. Click a button above to add one.</p>
              ) : (
                <div className="space-y-2">
                  {uiNodes.map((node) => (
                    <div key={node.id} className="grid grid-cols-1 gap-2 rounded border border-surface-line bg-surface-1 p-2 sm:grid-cols-[90px_1fr_1fr_120px_auto]">
                      <span className="self-center font-mono text-[10px] uppercase text-zinc-400">{node.type}</span>
                      <input
                        value={node.label}
                        onChange={(e) => updateUiNode(node.id, { label: e.target.value })}
                        placeholder="Label (use {{var}})"
                        className="rounded border border-surface-line bg-surface-0 px-2 py-1 text-[11px] text-zinc-100"
                      />
                      <input
                        value={node.type === "button" ? (node.event ?? "") : (node.value ?? "")}
                        onChange={(e) =>
                          updateUiNode(
                            node.id,
                            node.type === "button" ? { event: e.target.value } : { value: e.target.value }
                          )
                        }
                        placeholder={node.type === "button" ? "Event name" : "Value / {{var}}"}
                        className="rounded border border-surface-line bg-surface-0 px-2 py-1 text-[11px] text-zinc-100"
                      />
                      <select
                        value={node.anchor}
                        onChange={(e) => updateUiNode(node.id, { anchor: e.target.value as UiAnchor })}
                        className="rounded border border-surface-line bg-surface-0 px-1.5 py-1 text-[11px] text-zinc-200"
                      >
                        {ANCHORS.map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => deleteUiNode(node.id)}
                        className="px-1.5 text-[11px] text-zinc-400 hover:text-red-400"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "output" && (
            <div className="space-y-2 font-mono text-[11px]">
              <div className="flex justify-end">
                <button type="button" onClick={onClearLogs} className="text-zinc-400 hover:text-white">
                  Clear
                </button>
              </div>
              {logs.length === 0 ? (
                <p className="text-zinc-400">Hit Play to run scripts and view output here.</p>
              ) : (
                logs.map((line, i) => (
                  <p key={i} className={line.startsWith("Error:") ? "text-red-400" : "text-zinc-200"}>
                    {line}
                  </p>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
