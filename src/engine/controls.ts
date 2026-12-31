export interface InputState {
  forward: number;
  right: number;
  jump: boolean;
  sprint: boolean;
  yaw: number;
  pitch: number;
  zoom: number;
}

export function attachControls(
  canvas: HTMLCanvasElement,
  onToggleMenu?: () => void
): { state: InputState; dispose: () => void } {
  const keys = new Set<string>();
  const state: InputState = {
    forward: 0,
    right: 0,
    jump: false,
    sprint: false,
    yaw: 0,
    pitch: 0.35,
    zoom: 16,
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const syncAxes = () => {
    const f = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const r = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    state.forward = f;
    state.right = r;
    state.jump = keys.has(" ");
    state.sprint = keys.has("shift");
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const k = e.key.toLowerCase();
    if (k === "escape") {
      onToggleMenu?.();
      return;
    }
    if (k === "i") {
      state.zoom = Math.max(5, state.zoom - 2);
      return;
    }
    if (k === "o") {
      state.zoom = Math.min(48, state.zoom + 2);
      return;
    }
    keys.add(k);
    syncAxes();
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
    syncAxes();
  };

  const onMouseDown = (e: MouseEvent) => {
    if (e.button === 2 || e.button === 0) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.yaw -= dx * 0.006;
    state.pitch = Math.max(0.08, Math.min(1.25, state.pitch + dy * 0.005));
  };
  const onMouseUp = () => {
    dragging = false;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    state.zoom = Math.max(5, Math.min(48, state.zoom + e.deltaY * 0.015));
  };
  const onContextMenu = (e: MouseEvent) => e.preventDefault();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);

  return {
    state,
    dispose: () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
