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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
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

  // PC mouse drag camera state
  let mouseDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Multi-touch canvas map (supports 1-finger orbit, 2+ finger pinch-zoom + midpoint orbit)
  const touches = new Map<number, { x: number; y: number }>();
  let prevPinchDist: number | null = null;
  let prevMidX: number | null = null;
  let prevMidY: number | null = null;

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

  const resetAllInputs = () => {
    keys.clear();
    touchForward = 0;
    touchRight = 0;
    touchJump = false;
    mouseDragging = false;
    touches.clear();
    prevPinchDist = null;
    prevMidX = null;
    prevMidY = null;
    syncAxes();
  };

  const resetPinchBaseline = () => {
    if (touches.size >= 2) {
      const pts = Array.from(touches.values());
      prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      prevMidX = (pts[0].x + pts[1].x) * 0.5;
      prevMidY = (pts[0].y + pts[1].y) * 0.5;
    } else {
      prevPinchDist = null;
      prevMidX = null;
      prevMidY = null;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isEditableTarget(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === "escape") {
      onToggleMenu?.();
      return;
    }
    if (k === " " || k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") {
      e.preventDefault();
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
    if (isEditableTarget(e.target)) return;
    keys.delete(e.key.toLowerCase());
    syncAxes();
  };

  const onMouseDown = (e: MouseEvent) => {
    if (e.button === 0 || e.button === 2) {
      mouseDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!mouseDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    state.yaw -= dx * 0.006;
    state.pitch = Math.max(0.08, Math.min(1.25, state.pitch + dy * 0.005));
  };
  const onMouseUp = () => {
    mouseDragging = false;
  };

  // Multi-touch handler (1 finger = orbit, 2+ fingers = pinch-to-zoom + midpoint orbit)
  const onTouchStart = (e: TouchEvent) => {
    if (e.target !== canvas) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      touches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    resetPinchBaseline();
  };

  const onTouchMove = (e: TouchEvent) => {
    if (touches.size === 0) return;

    if (touches.size === 1) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const prev = touches.get(t.identifier);
        if (!prev) continue;
        const dx = t.clientX - prev.x;
        const dy = t.clientY - prev.y;
        prev.x = t.clientX;
        prev.y = t.clientY;
        state.yaw -= dx * 0.007;
        state.pitch = Math.max(0.08, Math.min(1.25, state.pitch + dy * 0.006));
      }
      return;
    }

    // Update all changed touches for 2+ finger pinch/orbit
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const existing = touches.get(t.identifier);
      if (existing) {
        existing.x = t.clientX;
        existing.y = t.clientY;
      }
    }

    const pts = Array.from(touches.values());
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const midX = (pts[0].x + pts[1].x) * 0.5;
    const midY = (pts[0].y + pts[1].y) * 0.5;

    if (prevPinchDist !== null) {
      const deltaDist = prevPinchDist - dist;
      state.zoom = Math.max(5, Math.min(48, state.zoom + deltaDist * 0.07));
    }
    if (prevMidX !== null && prevMidY !== null) {
      const dx = midX - prevMidX;
      const dy = midY - prevMidY;
      state.yaw -= dx * 0.006;
      state.pitch = Math.max(0.08, Math.min(1.25, state.pitch + dy * 0.005));
    }

    prevPinchDist = dist;
    prevMidX = midX;
    prevMidY = midY;
  };

  const onTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      touches.delete(e.changedTouches[i].identifier);
    }
    resetPinchBaseline();
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    state.zoom = Math.max(5, Math.min(48, state.zoom + e.deltaY * 0.015));
  };
  const onContextMenu = (e: MouseEvent) => e.preventDefault();
  const onVisibilityChange = () => {
    if (document.visibilityState !== "visible") resetAllInputs();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", resetAllInputs);
  document.addEventListener("visibilitychange", onVisibilityChange);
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
      window.removeEventListener("blur", resetAllInputs);
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
