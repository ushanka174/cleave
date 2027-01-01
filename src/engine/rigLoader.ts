import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AvatarSkin } from "./playerRig";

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

/**
 * Clones the cached `player.glb` rig, applies avatar skin colors, and wires
 * lightweight walk/idle limb animation.
 *
 * Joint order in the exported `player.glb`:
 *   root[0] -> upperBody[0] (torso[0], headGroup[2], leftArm[3], rightArm[4]),
 *              leftLeg[1], rightLeg[2]
 */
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

  const body = clone.children[0];
  const upperBody = body?.children[0];
  const torso = upperBody?.children[0];
  const headGroup = upperBody?.children[2];
  const leftArm = upperBody?.children[3];
  const rightArm = upperBody?.children[4];
  const leftLeg = body?.children[1];
  const rightLeg = body?.children[2];

  setMeshColor(torso, skin.torso);
  setMeshColor(headGroup, skin.head);
  setMeshColor(leftArm, skin.leftArm);
  setMeshColor(rightArm, skin.rightArm);
  setMeshColor(leftLeg, skin.leftLeg);
  setMeshColor(rightLeg, skin.rightLeg);

  let phase = 0;

  return {
    root: clone,
    updateAnimation: (dt: number, speed: number, grounded: boolean) => {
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
    },
    dispose: () => {
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
