import * as THREE from "three";
import type { SceneData } from "@/types/scene";
import { applyClearBlueSky } from "./skybox";
import { loadSceneObjects } from "./sceneLoader";
import { createOriginalRig } from "./originalRig";
import { createBlockRig, type AvatarSkin } from "./playerRig";
import { attachControls } from "./controls";
import {
  createChatBubbleSprite,
  createNameTagSprite,
  type SpriteHandle,
} from "./sprites";

const WALK_SPEED = 16;
const SPRINT_SPEED = 24;
const JUMP_VELOCITY = 22;
const GRAVITY = 56;
const REMOTE_TIMEOUT_MS = 8500;
const SYNC_ACTIVE_MS = 80;
const SYNC_IDLE_MS = 1200;

export interface PlayerTransformPayload {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  speed: number;
  grounded: boolean;
}

export interface RemotePlayerState extends PlayerTransformPayload {
  id: string;
  username: string;
  skin?: AvatarSkin;
}

export interface RuntimeOptions {
  sceneData: SceneData;
  skin: AvatarSkin;
  localPlayerId?: string;
  onLocalTransform?: (state: PlayerTransformPayload) => void;
  onToggleMenu?: () => void;
  onError?: (message: string) => void;
}

type RigHandle = {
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

interface RemotePlayer {
  id: string;
  username: string;
  skinKey: string;
  rig: RigHandle;
  curPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  curYaw: number;
  targetYaw: number;
  vy: number;
  speed: number;
  grounded: boolean;
  lastSeenAt: number;
  nameHandle: SpriteHandle | null;
  chatHandle: SpriteHandle | null;
  chatExpiresAt: number;
}

function buildRig(skin: AvatarSkin, onError?: (msg: string) => void): RigHandle {
  try {
    return createOriginalRig(skin);
  } catch (err) {
    console.warn("Original rig failed, falling back to basic block rig:", err);
    onError?.(`Original rig error: ${err instanceof Error ? err.message : String(err)}`);
    const basic = createBlockRig(skin);
    return {
      root: basic.root,
      updateAnimation: (dt, speed, grounded) => basic.updateAnimation(dt, speed, grounded),
      dispose: () => basic.dispose(),
    };
  }
}

export function createGameRuntime(
  container: HTMLElement,
  opts: RuntimeOptions
): {
  setTouchMove: (forward: number, right: number) => void;
  setTouchJump: (pressed: boolean) => void;
  setTouchSprint: (active: boolean) => void;
  showChatBubble: (text: string, userId?: string) => void;
  upsertRemotePlayer: (state: RemotePlayerState) => void;
  removeRemotePlayer: (id: string) => void;
  setLocalPlayerId: (id: string) => void;
  dispose: () => void;
} {
  const initW = Math.max(1, container.clientWidth || window.innerWidth);
  const initH = Math.max(1, container.clientHeight || window.innerHeight);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH);
  renderer.setClearColor(0x6cb8ff, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6cb8ff);

  let disposeSky: (() => void) | null = null;
  let sunLight: THREE.DirectionalLight | null = null;
  let sunDir = new THREE.Vector3(0.45, 0.72, 0.52).normalize();
  try {
    const sky = applyClearBlueSky(scene);
    disposeSky = sky.dispose;
    sunLight = sky.sun;
    sunDir = sky.sunDir;
  } catch (err) {
    console.warn("Skybox fallback to solid blue:", err);
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x6b7280, 0.95));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.copy(sunDir.clone().multiplyScalar(80));
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    scene.add(sun.target);
    sunLight = sun;
  }

  const camera = new THREE.PerspectiveCamera(60, initW / initH, 0.1, 1000);
  const world = loadSceneObjects(scene, opts.sceneData);

  const rig = buildRig(opts.skin, opts.onError);
  scene.add(rig.root);

  // Local player overhead chat bubble
  let localChatHandle: SpriteHandle | null = null;
  let localChatExpiresAt = 0;

  const clearLocalChatBubble = () => {
    localChatHandle?.dispose();
    localChatHandle = null;
    localChatExpiresAt = 0;
  };

  // Remote players keyed by player id
  const remotePlayers = new Map<string, RemotePlayer>();
  let localPlayerId = opts.localPlayerId ?? "";

  const clearRemoteChat = (rp: RemotePlayer) => {
    rp.chatHandle?.dispose();
    rp.chatHandle = null;
    rp.chatExpiresAt = 0;
  };

  const removeRemotePlayer = (id: string) => {
    const rp = remotePlayers.get(id);
    if (!rp) return;
    clearRemoteChat(rp);
    rp.nameHandle?.dispose();
    scene.remove(rp.rig.root);
    rp.rig.dispose();
    remotePlayers.delete(id);
  };

  const upsertRemotePlayer = (state: RemotePlayerState) => {
    if (!state?.id) return;
    if (localPlayerId && state.id === localPlayerId) return;

    const now = performance.now();
    const skin: AvatarSkin = state.skin
      ? { ...opts.skin, ...state.skin }
      : {
          head: "#fcd5b5",
          torso: "#3b82f6",
          leftArm: "#fcd5b5",
          rightArm: "#fcd5b5",
          leftLeg: "#1e293b",
          rightLeg: "#1e293b",
          face: "smile",
          hat: "none",
          back: "none",
        };
    const skinKey = JSON.stringify(skin);
    let rp = remotePlayers.get(state.id);

    if (!rp) {
      const remoteRig = buildRig(skin);
      remoteRig.root.position.set(state.x, state.y, state.z);
      remoteRig.root.rotation.y = state.yaw;
      scene.add(remoteRig.root);

      const nameHandle = createNameTagSprite(state.username || "Player");
      if (nameHandle) {
        nameHandle.sprite.position.set(state.x, state.y + 5.75, state.z);
        scene.add(nameHandle.sprite);
      }

      rp = {
        id: state.id,
        username: state.username || "Player",
        skinKey,
        rig: remoteRig,
        curPos: new THREE.Vector3(state.x, state.y, state.z),
        targetPos: new THREE.Vector3(state.x, state.y, state.z),
        curYaw: state.yaw,
        targetYaw: state.yaw,
        vy: state.vy,
        speed: state.speed,
        grounded: state.grounded,
        lastSeenAt: now,
        nameHandle,
        chatHandle: null,
        chatExpiresAt: 0,
      };
      remotePlayers.set(state.id, rp);
      return;
    }

    if (rp.username !== (state.username || "Player")) {
      rp.username = state.username || "Player";
      rp.nameHandle?.dispose();
      rp.nameHandle = createNameTagSprite(rp.username);
      if (rp.nameHandle) {
        rp.nameHandle.sprite.position.set(rp.curPos.x, rp.curPos.y + 5.75, rp.curPos.z);
        scene.add(rp.nameHandle.sprite);
      }
    }

    if (rp.skinKey !== skinKey) {
      scene.remove(rp.rig.root);
      rp.rig.dispose();
      rp.rig = buildRig(skin);
      rp.rig.root.position.copy(rp.curPos);
      rp.rig.root.rotation.y = rp.curYaw;
      scene.add(rp.rig.root);
      rp.skinKey = skinKey;
    }

    rp.targetPos.set(state.x, state.y, state.z);
    rp.targetYaw = state.yaw;
    rp.vy = state.vy;
    rp.speed = state.speed;
    rp.grounded = state.grounded;
    rp.lastSeenAt = now;
  };

  const showChatBubble = (rawText: string, userId?: string) => {
    const isLocal = !userId || (localPlayerId ? userId === localPlayerId : true);
    if (isLocal) {
      clearLocalChatBubble();
      const handle = createChatBubbleSprite(rawText);
      if (!handle) return;
      handle.sprite.position.set(pos.x, pos.y + 6.4, pos.z);
      scene.add(handle.sprite);
      localChatHandle = handle;
      localChatExpiresAt = performance.now() + 5000;
      return;
    }

    const rp = remotePlayers.get(userId);
    if (!rp) return;
    clearRemoteChat(rp);
    const handle = createChatBubbleSprite(rawText);
    if (!handle) return;
    handle.sprite.position.set(rp.curPos.x, rp.curPos.y + 7.1, rp.curPos.z);
    scene.add(handle.sprite);
    rp.chatHandle = handle;
    rp.chatExpiresAt = performance.now() + 5000;
  };

  const controls = attachControls(renderer.domElement, opts.onToggleMenu);

  const pos = world.spawnPoint.clone();
  let velY = 0;
  let grounded = false;
  let playerYaw = 0;
  let lastSyncSentAt = 0;
  let lastSentMoving = false;
  const sunOffset = sunDir.clone().multiplyScalar(80);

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

      // Keep shadow frustum centered on player for sharp shadows anywhere on the map
      if (sunLight) {
        sunLight.target.position.set(pos.x, pos.y, pos.z);
        sunLight.position.set(pos.x + sunOffset.x, pos.y + sunOffset.y, pos.z + sunOffset.z);
        sunLight.target.updateMatrixWorld();
      }

      // Broadcast throttled local transform
      if (opts.onLocalTransform) {
        const isMoving = hasMove || !grounded;
        const interval = isMoving || lastSentMoving ? SYNC_ACTIVE_MS : SYNC_IDLE_MS;
        if (ts - lastSyncSentAt >= interval) {
          lastSyncSentAt = ts;
          lastSentMoving = isMoving;
          opts.onLocalTransform({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw: playerYaw,
            vy: velY,
            speed: hasMove ? moveSpeed : 0,
            grounded,
          });
        }
      }

      // Local chat bubble fade + follow
      if (localChatHandle) {
        const remaining = localChatExpiresAt - ts;
        if (remaining <= 0) {
          clearLocalChatBubble();
        } else {
          localChatHandle.sprite.position.set(pos.x, pos.y + 6.4, pos.z);
          const mat = localChatHandle.sprite.material as THREE.SpriteMaterial;
          mat.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
        }
      }

      // Interpolate remote players, update name tags & chat bubbles, prune stale players
      const staleIds: string[] = [];
      const blend = Math.min(1, 14 * dt);
      remotePlayers.forEach((rp, id) => {
        if (ts - rp.lastSeenAt > REMOTE_TIMEOUT_MS) {
          staleIds.push(id);
          return;
        }
        rp.curPos.lerp(rp.targetPos, blend);
        let diff = rp.targetYaw - rp.curYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rp.curYaw += diff * blend;

        rp.rig.root.position.copy(rp.curPos);
        rp.rig.root.rotation.y = rp.curYaw;
        rp.rig.updateAnimation(
          dt,
          rp.speed,
          rp.grounded,
          Math.sin(rp.curYaw) * rp.speed,
          Math.cos(rp.curYaw) * rp.speed,
          rp.vy,
          rp.curYaw
        );

        if (rp.nameHandle) {
          rp.nameHandle.sprite.position.set(rp.curPos.x, rp.curPos.y + 5.75, rp.curPos.z);
        }
        if (rp.chatHandle) {
          const remaining = rp.chatExpiresAt - ts;
          if (remaining <= 0) {
            clearRemoteChat(rp);
          } else {
            rp.chatHandle.sprite.position.set(rp.curPos.x, rp.curPos.y + 7.1, rp.curPos.z);
            const mat = rp.chatHandle.sprite.material as THREE.SpriteMaterial;
            mat.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
          }
        }
      });
      for (const id of staleIds) {
        removeRemotePlayer(id);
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
    upsertRemotePlayer,
    removeRemotePlayer,
    setLocalPlayerId: (id: string) => { localPlayerId = id; },
    dispose: () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      clearLocalChatBubble();
      Array.from(remotePlayers.keys()).forEach((id) => removeRemotePlayer(id));
      controls.dispose();
      disposeSky?.();
      world.dispose();
      rig.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
