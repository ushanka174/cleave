export interface InputState {
  forward: number;
  right: number;
  jump: boolean;
  sprint: boolean;
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface ControlsHandle {
  state: InputState;
  setTouchMove: (forward: number, right: number) => void;
  setTouchJump: (pressed: boolean) => void;
  setTouchSprint: (active: boolean) => void;
  dispose: () => void;
}

export function attachControls(
  canvas: HTMLCanvasElement,
  onToggleMenu?: () => void
): ControlsHandle {
  const keys = new Set<string>();
  let touchForward = 0;
  let touchRight = 0;
  let touchJump = false;
  let touchSprint = false;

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
  let activeTouchId: number | null = null;
  let lastX = 0;
  let lastY = 0;

  const syncAxes = () => {
    const kf =
      (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
      (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const kr =
      (keys.has("d") || keys.has("arrowright") ? 1 : 0) -
      (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    state.forward = Math.max(-1, Math.min(1, kf + touchForward));
    state.right = Math.max(-1, Math.min(1, kr + touchRight));
    state.jump = keys.has(" ") || touchJump;
    state.sprint = keys.has("shift") || touchSprint;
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
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
      return;
    }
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

  // Single-finger touch camera orbit directly on the canvas
  const onTouchStart = (e: TouchEvent) => {
    if (activeTouchId !== null || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    lastX = t.clientX;
    lastY = t.clientY;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== activeTouchId) continue;
      const dx = t.clientX - lastX;
      const dy = t.clientY - lastY;
      lastX = t.clientX;
      lastY = t.clientY;
      state.yaw -= dx * 0.007;
      state.pitch = Math.max(0.08, Math.min(1.25, state.pitch + dy * 0.006));
      break;
    }
  };
  const onTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === activeTouchId) {
        activeTouchId = null;
        break;
      }
    }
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
  canvas.addEventListener("touchstart", onTouchStart, { passive: true });
  canvas.addEventListener("touchmove", onTouchMove, { passive: true });
  canvas.addEventListener("touchend", onTouchEnd, { passive: true });
  canvas.addEventListener("touchcancel", onTouchEnd, { passive: true });
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);

  return {
    state,
    setTouchMove: (forward: number, right: number) => {
      touchForward = forward;
      touchRight = right;
      syncAxes();
    },
    setTouchJump: (pressed: boolean) => {
      touchJump = pressed;
      syncAxes();
    },
    setTouchSprint: (active: boolean) => {
      touchSprint = active;
      syncAxes();
    },
    dispose: () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchmove", onTouchMove);
      canvas.removeEventListener("touchend", onTouchEnd);
      canvas.removeEventListener("touchcancel", onTouchEnd);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
