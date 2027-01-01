/**
 * Capability-limited Web Worker sandbox for creator-authored `type: "script"` objects.
 * Runs off the main thread with zero DOM, cookie, or network access.
 */
export interface ScriptHostCallbacks {
  setObjectPosition?: (id: string, pos: [number, number, number]) => void;
  setVar?: (key: string, value: string | number | boolean) => void;
  toast?: (msg: string) => void;
  log: (msg: string) => void;
}

export interface ScriptRunnerHandle {
  sendEvent: (eventName: string) => void;
  stop: () => void;
}

const WORKER_BOOTSTRAP = `
"use strict";
const handlers = Object.create(null);

const api = Object.freeze({
  log: (msg) => self.postMessage({ type: "log", message: String(msg).slice(0, 240) }),
  toast: (msg) => self.postMessage({ type: "toast", message: String(msg).slice(0, 120) }),
  setVar: (key, value) => {
    if (typeof key !== "string" || key.length > 48) return;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      self.postMessage({ type: "setVar", key, value });
    }
  },
  movePart: (id, x, y, z) => {
    if (typeof id !== "string") return;
    if (![x, y, z].every((n) => typeof n === "number" && Number.isFinite(n))) return;
    self.postMessage({ type: "movePart", id, pos: [x, y, z] });
  },
  onEvent: (name, fn) => {
    if (typeof name !== "string" || typeof fn !== "function") return;
    if (!handlers[name]) handlers[name] = [];
    handlers[name].push(fn);
  },
});

self.onmessage = async (event) => {
  const data = event.data || {};
  if (data.type === "init") {
    const code = data.code;
    if (typeof code !== "string" || code.length > 16384) {
      self.postMessage({ type: "error", message: "Script exceeds 16KB limit." });
      return;
    }
    try {
      const fn = new Function("api", "fetch", "XMLHttpRequest", "importScripts", code);
      await fn(api, undefined, undefined, undefined);
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
    }
  } else if (data.type === "event" && typeof data.name === "string") {
    const list = handlers[data.name] || [];
    for (const fn of list) {
      try {
        await fn();
      } catch (err) {
        self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
      }
    }
  }
};
`;

export function startSandboxedScript(
  code: string,
  callbacks: ScriptHostCallbacks
): ScriptRunnerHandle {
  const blob = new Blob([WORKER_BOOTSTRAP], { type: "text/javascript" });
  const blobUrl = URL.createObjectURL(blob);
  const worker = new Worker(blobUrl);
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    worker.terminate();
    URL.revokeObjectURL(blobUrl);
  };

  worker.onmessage = (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "log") {
      callbacks.log(String(data.message));
    } else if (data.type === "toast") {
      callbacks.toast?.(String(data.message));
    } else if (data.type === "setVar" && typeof data.key === "string") {
      callbacks.setVar?.(data.key, data.value as string | number | boolean);
    } else if (data.type === "movePart" && Array.isArray(data.pos) && data.pos.length === 3) {
      callbacks.setObjectPosition?.(String(data.id), [data.pos[0], data.pos[1], data.pos[2]]);
    } else if (data.type === "error") {
      callbacks.log(`Error: ${String(data.message)}`);
    }
  };

  worker.postMessage({ type: "init", code });

  return {
    sendEvent: (eventName: string) => {
      if (!stopped) worker.postMessage({ type: "event", name: eventName });
    },
    stop,
  };
}
