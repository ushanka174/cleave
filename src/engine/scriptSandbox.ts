/**
 * Capability-limited Web Worker sandbox for future user-authored `type: "script"` objects.
 * Runs off the main thread with zero DOM, cookie, or localStorage access and a hard timeout.
 */
export interface ScriptHostCallbacks {
  getObjectPosition: (id: string) => [number, number, number] | null;
  setObjectPosition: (id: string, pos: [number, number, number]) => void;
  log: (msg: string) => void;
}

const WORKER_BOOTSTRAP = `
"use strict";
self.onmessage = async (event) => {
  const { code } = event.data || {};
  if (typeof code !== "string" || code.length > 32768) {
    self.postMessage({ type: "error", message: "Invalid script payload" });
    return;
  }
  const api = Object.freeze({
    log: (msg) => self.postMessage({ type: "log", message: String(msg).slice(0, 200) }),
    movePart: (id, x, y, z) => {
      if (typeof id !== "string") return;
      if (![x, y, z].every((n) => typeof n === "number" && Number.isFinite(n))) return;
      self.postMessage({ type: "movePart", id, pos: [x, y, z] });
    },
  });
  try {
    const fn = new Function("api", "fetch", "XMLHttpRequest", "importScripts", code);
    await fn(api, undefined, undefined, undefined);
    self.postMessage({ type: "done" });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
  }
};
`;

export function runSandboxedScript(
  code: string,
  callbacks: ScriptHostCallbacks,
  timeoutMs = 2000
): () => void {
  const blob = new Blob([WORKER_BOOTSTRAP], { type: "text/javascript" });
  const blobUrl = URL.createObjectURL(blob);
  const worker = new Worker(blobUrl);

  const stop = () => {
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(blobUrl);
  };

  const timer = setTimeout(() => {
    callbacks.log("Script terminated: exceeded time limit.");
    stop();
  }, timeoutMs);

  worker.onmessage = (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "log") callbacks.log(String(data.message));
    else if (data.type === "movePart" && Array.isArray(data.pos) && data.pos.length === 3) {
      callbacks.setObjectPosition(String(data.id), [data.pos[0], data.pos[1], data.pos[2]]);
    } else if (data.type === "error") {
      callbacks.log(`Script error: ${String(data.message)}`);
      stop();
    } else if (data.type === "done") {
      stop();
    }
  };

  worker.postMessage({ code });
  return stop;
}
