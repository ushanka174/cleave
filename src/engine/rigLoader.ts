import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AvatarSkin } from "./playerRig";
import {
  applyAccessoryPose,
  resolveAccessoryAction,
  type ActionSpec,
} from "./accessoryAnims";

const DEFAULT_RIG_URL =
  process.env.NEXT_PUBLIC_PLAYER_RIG_GLB_URL ?? "/assets/rigs/player.glb";

let cachedTemplate: Promise<THREE.Group | null> | null = null;

/**
 * Loads `/assets/rigs/player.glb` once and caches the template scene.
 */
export function loadPlayerRigGlb(url = DEFAULT_RIG_URL): Promise<THREE.Group | null> {
  if (!cachedTemplate) {
    const loader = new GLTFLoader();
    cachedTemplate = new Promise<THREE.Group | null>((resolve) => {
      loader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return cachedTemplate;
}

export interface GlbRigInstance {
  root: THREE.Group;
  action: ActionSpec;
  triggerAction: () => void;
  updateAnimation: (dt: number, speed: number, grounded: boolean) => void;
  dispose: () => void;
}

function setMeshColor(node: THREE.Object3D | undefined, hex: string | undefined) {
  if (!node || !hex) return;
  node.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof THREE.MeshStandardMaterial && !mat.map) {
      mat.color.set(hex);
    }
  });
}

export async function clonePlayerRigGlb(
  skin: AvatarSkin,
  url = DEFAULT_RIG_URL
): Promise<GlbRigInstance | null> {
  const template = await loadPlayerRigGlb(url);
  if (!template) return null;

  const clone = template.clone(true);
  const ownedMaterials: THREE.Material[] = [];
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material) {
      const mat = Array.isArray(obj.material)
        ? obj.material.map((m) => m.clone())
        : obj.material.clone();
      obj.material = mat;
      if (Array.isArray(mat)) ownedMaterials.push(...mat);
      else ownedMaterials.push(mat);
    }
  });

  const body = clone.getObjectByName("bodyPivot") ?? clone.children[0];
  const upperBody = clone.getObjectByName("torso") ?? body?.children[0];
  const torso = clone.getObjectByName("torsoMesh") ?? upperBody?.children[0];
  const head = clone.getObjectByName("head") ?? upperBody?.children[2];
  const leftArm = clone.getObjectByName("leftArm") ?? upperBody?.children[3];
  const rightArm = clone.getObjectByName("rightArm") ?? upperBody?.children[4];
  const leftLeg = clone.getObjectByName("leftLeg") ?? body?.children[1];
  const rightLeg = clone.getObjectByName("rightLeg") ?? body?.children[2];

  // Guarantee exact joint offsets matching the procedural Cleave rig
  if (body) body.position.set(0, 2, 0);
  if (upperBody) upperBody.position.set(0, 1, 0);
  if (head) head.position.set(0, 1, 0);
  if (leftArm) leftArm.position.set(1.5, 0.5, 0);
  if (rightArm) rightArm.position.set(-1.5, 0.5, 0);
  if (leftLeg) leftLeg.position.set(0.5, 0, 0);
  if (rightLeg) rightLeg.position.set(-0.5, 0, 0);

  const baseBodyY = 2;

  setMeshColor(torso, skin.torso);
  setMeshColor(head, skin.head);
  setMeshColor(leftArm, skin.leftArm);
  setMeshColor(rightArm, skin.rightArm);
  setMeshColor(leftLeg, skin.leftLeg);
  setMeshColor(rightLeg, skin.rightLeg);

  const action = resolveAccessoryAction(skin.hat, skin.back);
  let phase = 0;
  let actionElapsed = -1;

  return {
    root: clone,
    action,
    triggerAction: () => {
      actionElapsed = 0;
    },
    updateAnimation: (dt: number, speed: number, grounded: boolean) => {
      // Reset joint transforms cleanly each frame before layering walk + accessory anim
      if (body) body.position.y = baseBodyY;
      if (upperBody) upperBody.rotation.set(0, 0, 0);
      if (head) head.rotation.set(0, 0, 0);
      if (leftArm) leftArm.rotation.set(0, 0, 0);
      if (rightArm) rightArm.rotation.set(0, 0, 0);
      if (leftLeg) leftLeg.rotation.set(0, 0, 0);
      if (rightLeg) rightLeg.rotation.set(0, 0, 0);

      const moveFactor = Math.min(1, speed / 12);
      if (moveFactor > 0.05 && grounded) {
        phase += dt * (6 + speed * 0.35);
      } else {
        phase += dt * 1.5;
      }
      const swing = grounded ? Math.sin(phase) * 0.55 * moveFactor : 0.25;
      if (leftArm) leftArm.rotation.x = swing;
      if (rightArm) rightArm.rotation.x = -swing;
      if (leftLeg) leftLeg.rotation.x = -swing;
      if (rightLeg) rightLeg.rotation.x = swing;

      if (actionElapsed >= 0) {
        actionElapsed += dt;
        const progress = actionElapsed / action.durationSec;
        if (progress >= 1) {
          actionElapsed = -1;
        } else {
          applyAccessoryPose(
            action.id,
            progress,
            {
              body,
              upperBody,
              head,
              leftArm,
              rightArm,
              leftLeg,
              rightLeg,
            },
            baseBodyY
          );
        }
      }
    },
    dispose: () => {
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
