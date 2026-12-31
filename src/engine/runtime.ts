import * as THREE from "three";
import type { SceneData } from "@/types/scene";
import { applyClearBlueSky } from "./skybox";
import { loadSceneObjects } from "./sceneLoader";
import { createOriginalRig } from "./originalRig";
import type { AvatarSkin } from "./playerRig";
import { attachControls } from "./controls";

const WALK_SPEED = 16;
const SPRINT_SPEED = 24;
const JUMP_VELOCITY = 22;
const GRAVITY = 56;

export interface RuntimeOptions {
  sceneData: SceneData;
  skin: AvatarSkin;
  onToggleMenu?: () => void;
}

export function createGameRuntime(
  container: HTMLElement,
  opts: RuntimeOptions
): { dispose: () => void } {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const initW = Math.max(1, container.clientWidth || window.innerWidth);
  const initH = Math.max(1, container.clientHeight || window.innerHeight);
  renderer.setSize(initW, initH);
  renderer.shadowMap.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  applyClearBlueSky(scene);

  const camera = new THREE.PerspectiveCamera(
    60,
    initW / initH,
    0.1,
    1000
  );

  const world = loadSceneObjects(scene, opts.sceneData);
  const rig = createOriginalRig(opts.skin);
  scene.add(rig.root);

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

  const tick = (ts: number) => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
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
      const targetYaw = Math.atan2(-moveDir.x, -moveDir.z);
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

    // Simple AABB floor landing check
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

    // Respawn if player falls off the baseplate
    if (pos.y < -60) {
      pos.copy(world.spawnPoint);
      velY = 0;
    }

    rig.root.position.copy(pos);
    rig.root.rotation.y = playerYaw;
    rig.updateAnimation(dt, hasMove ? moveSpeed : 0, grounded, hasMove ? moveDir.x * moveSpeed : 0, hasMove ? moveDir.z * moveSpeed : 0, velY, playerYaw);

    const lookTarget = new THREE.Vector3(pos.x, pos.y + 3.6, pos.z);
    const camOffset = new THREE.Vector3(
      Math.sin(inp.yaw) * Math.cos(inp.pitch) * inp.zoom,
      Math.sin(inp.pitch) * inp.zoom,
      Math.cos(inp.yaw) * Math.cos(inp.pitch) * inp.zoom
    );
    camera.position.copy(lookTarget).add(camOffset);
    camera.lookAt(lookTarget);

    renderer.render(scene, camera);
  };

  rafId = requestAnimationFrame(tick);

  return {
    dispose: () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      world.dispose();
      rig.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
