import * as THREE from "three";
import type { SceneData } from "@/types/scene";
import { applyClearBlueSky } from "./skybox";
import { loadSceneObjects } from "./sceneLoader";
import { createOriginalRig } from "./originalRig";
import { createBlockRig, type AvatarSkin } from "./playerRig";
import { attachControls } from "./controls";

const WALK_SPEED = 16;
const SPRINT_SPEED = 24;
const JUMP_VELOCITY = 22;
const GRAVITY = 56;

export interface RuntimeOptions {
  sceneData: SceneData;
  skin: AvatarSkin;
  onToggleMenu?: () => void;
  onError?: (message: string) => void;
}

export function createGameRuntime(
  container: HTMLElement,
  opts: RuntimeOptions
): {
  setTouchMove: (forward: number, right: number) => void;
  setTouchJump: (pressed: boolean) => void;
  setTouchSprint: (active: boolean) => void;
  showChatBubble: (text: string) => void;
  dispose: () => void;
} {
  const initW = Math.max(1, container.clientWidth || window.innerWidth);
  const initH = Math.max(1, container.clientHeight || window.innerHeight);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH);
  renderer.setClearColor(0x6cb8ff, 1);
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6cb8ff);

  let disposeSky: (() => void) | null = null;
  try {
    disposeSky = applyClearBlueSky(scene);
  } catch (err) {
    console.warn("Skybox fallback to solid blue:", err);
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x6b7280, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(50, 80, 60);
    scene.add(sun);
  }

  const camera = new THREE.PerspectiveCamera(60, initW / initH, 0.1, 1000);
  const world = loadSceneObjects(scene, opts.sceneData);

  let rig: {
    root: THREE.Group;
    updateAnimation: (
      dt: number,
      speed: number,
      grounded: boolean,
      vx?: number,
      vz?: number,
      vy?: number,
      yaw?: number
    ) => void;
    dispose: () => void;
  };

  try {
    rig = createOriginalRig(opts.skin);
  } catch (err) {
    console.warn("Original rig failed, falling back to basic block rig:", err);
    opts.onError?.(`Original rig error: ${err instanceof Error ? err.message : String(err)}`);
    const basic = createBlockRig(opts.skin);
    rig = {
      root: basic.root,
      updateAnimation: (dt, speed, grounded) => basic.updateAnimation(dt, speed, grounded),
      dispose: () => basic.dispose(),
    };
  }
  scene.add(rig.root);

  // Overhead 3D chat bubble sprite
  let chatSprite: THREE.Sprite | null = null;
  let chatTexture: THREE.CanvasTexture | null = null;
  let chatExpiresAt = 0;

  const clearChatBubble = () => {
    if (chatSprite) {
      scene.remove(chatSprite);
      (chatSprite.material as THREE.SpriteMaterial).dispose();
      chatSprite = null;
    }
    if (chatTexture) {
      chatTexture.dispose();
      chatTexture = null;
    }
    chatExpiresAt = 0;
  };

  const showChatBubble = (rawText: string) => {
    const text = rawText.trim().slice(0, 120);
    if (!text) return;
    clearChatBubble();

    const canvas = document.createElement("canvas");
    const maxW = 512;
    const padX = 28;
    const padY = 18;
    const fontSize = 28;
    const lineH = 36;
    const tmpCtx = canvas.getContext("2d");
    if (!tmpCtx) return;

    tmpCtx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (tmpCtx.measureText(test).width > maxW - padX * 2 && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    const visibleLines = lines.slice(0, 3);
    const widest = Math.max(
      90,
      ...visibleLines.map((l) => tmpCtx.measureText(l).width)
    );

    const w = Math.min(maxW, Math.ceil(widest + padX * 2));
    const bubbleH = visibleLines.length * lineH + padY * 2;
    const tailH = 16;
    canvas.width = w;
    canvas.height = bubbleH + tailH;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const r = 18;
    ctx.beginPath();
    ctx.moveTo(r, 2);
    ctx.lineTo(w - r, 2);
    ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
    ctx.lineTo(w - 2, bubbleH - r);
    ctx.quadraticCurveTo(w - 2, bubbleH - 2, w - r, bubbleH - 2);
    ctx.lineTo(w / 2 + 12, bubbleH - 2);
    ctx.lineTo(w / 2, bubbleH + tailH - 2);
    ctx.lineTo(w / 2 - 12, bubbleH - 2);
    ctx.lineTo(r, bubbleH - 2);
    ctx.quadraticCurveTo(2, bubbleH - 2, 2, bubbleH - r);
    ctx.lineTo(2, r);
    ctx.quadraticCurveTo(2, 2, r, 2);
    ctx.closePath();

    ctx.fillStyle = "rgba(250, 250, 250, 0.96)";
    ctx.fill();
    ctx.strokeStyle = "rgba(24, 24, 27, 0.3)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#18181b";
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    visibleLines.forEach((line, i) => {
      ctx.fillText(line, w / 2, padY + lineH * i + lineH / 2);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    const aspect = w / canvas.height;
    const spriteH = 0.85 + visibleLines.length * 0.28;
    sprite.scale.set(spriteH * aspect, spriteH, 1);
    sprite.renderOrder = 999;
    sprite.position.set(pos.x, pos.y + 6.4, pos.z);

    scene.add(sprite);
    chatTexture = tex;
    chatSprite = sprite;
    chatExpiresAt = performance.now() + 5000;
  };

  const controls = attachControls(renderer.domElement, opts.onToggleMenu);

  const pos = world.spawnPoint.clone();
  let velY = 0;
  let grounded = false;
  let playerYaw = 0;

  const onResize = () => {
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);

  let rafId = 0;
  let lastTs = performance.now();
  let stopped = false;

  const tick = (ts: number) => {
    if (stopped) return;
    rafId = requestAnimationFrame(tick);

    try {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const inp = controls.state;
      const moveSpeed = inp.sprint ? SPRINT_SPEED : WALK_SPEED;

      const camForward = new THREE.Vector3(-Math.sin(inp.yaw), 0, -Math.cos(inp.yaw));
      const camRight = new THREE.Vector3(Math.cos(inp.yaw), 0, -Math.sin(inp.yaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(camForward, inp.forward)
        .addScaledVector(camRight, inp.right);

      const hasMove = moveDir.lengthSq() > 0.001;
      if (hasMove) {
        moveDir.normalize();
        pos.x += moveDir.x * moveSpeed * dt;
        pos.z += moveDir.z * moveSpeed * dt;
        // Both rigs are canonical +Z forward: rotation.y = atan2(dx, dz) aligns front with moveDir
        const targetYaw = Math.atan2(moveDir.x, moveDir.z);
        let diff = targetYaw - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerYaw += diff * Math.min(1, 14 * dt);
      }

      if (grounded && inp.jump) {
        velY = JUMP_VELOCITY;
        grounded = false;
      }

      velY -= GRAVITY * dt;
      pos.y += velY * dt;

      grounded = false;
      for (const c of world.colliders) {
        if (pos.x >= c.minX - 0.8 && pos.x <= c.maxX + 0.8 && pos.z >= c.minZ - 0.8 && pos.z <= c.maxZ + 0.8) {
          if (pos.y <= c.maxY && pos.y >= c.maxY - 3.0 && velY <= 0) {
            pos.y = c.maxY;
            velY = 0;
            grounded = true;
          }
        }
      }

      if (pos.y < -60) {
        pos.copy(world.spawnPoint);
        velY = 0;
      }

      rig.root.position.copy(pos);
      rig.root.rotation.y = playerYaw;
      rig.updateAnimation(
        dt,
        hasMove ? moveSpeed : 0,
        grounded,
        hasMove ? moveDir.x * moveSpeed : 0,
        hasMove ? moveDir.z * moveSpeed : 0,
        velY,
        playerYaw
      );

      if (chatSprite) {
        const remaining = chatExpiresAt - ts;
        if (remaining <= 0) {
          clearChatBubble();
        } else {
          chatSprite.position.set(pos.x, pos.y + 6.4, pos.z);
          const mat = chatSprite.material as THREE.SpriteMaterial;
          mat.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
        }
      }

      const lookTarget = new THREE.Vector3(pos.x, pos.y + 3.6, pos.z);
      const camOffset = new THREE.Vector3(
        Math.sin(inp.yaw) * Math.cos(inp.pitch) * inp.zoom,
        Math.sin(inp.pitch) * inp.zoom,
        Math.cos(inp.yaw) * Math.cos(inp.pitch) * inp.zoom
      );
      camera.position.copy(lookTarget).add(camOffset);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);
    } catch (err) {
      stopped = true;
      cancelAnimationFrame(rafId);
      opts.onError?.(`Frame error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  rafId = requestAnimationFrame(tick);

  return {
    setTouchMove: controls.setTouchMove,
    setTouchJump: controls.setTouchJump,
    setTouchSprint: controls.setTouchSprint,
    showChatBubble,
    dispose: () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      clearChatBubble();
      controls.dispose();
      disposeSky?.();
      world.dispose();
      rig.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
