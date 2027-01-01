import type * as THREE from "three";

export interface AccessoryJoints {
  body?: THREE.Object3D;
  upperBody?: THREE.Object3D;
  head?: THREE.Object3D;
  hatGroup?: THREE.Object3D;
  backGroup?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
}

export type AccessoryActionId = "wave" | "dance";

export interface ActionSpec {
  id: AccessoryActionId;
  label: string;
  durationSec: number;
}

const ACTION_SPECS: Record<AccessoryActionId, ActionSpec> = {
  wave: { id: "wave", label: "Wave", durationSec: 1.55 },
  dance: { id: "dance", label: "Dance", durationSec: 3.0 },
};

export function getEmoteSpec(id: AccessoryActionId): ActionSpec {
  return ACTION_SPECS[id];
}

// Accessory emotes removed — defaults to standard Wave emote
export function resolveAccessoryAction(_hat?: string, _back?: string): ActionSpec {
  return ACTION_SPECS.wave;
}

export function resetAccessoryGroups(hatGroup?: THREE.Object3D, backGroup?: THREE.Object3D) {
  if (hatGroup) {
    hatGroup.position.set(0, 0, 0);
    hatGroup.rotation.set(0, 0, 0);
    hatGroup.scale.set(1, 1, 1);
  }
  if (backGroup) {
    backGroup.position.set(0, 0, 0);
    backGroup.rotation.set(0, 0, 0);
    backGroup.scale.set(1, 1, 1);
  }
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
const easeInOutCubic = (t: number) => {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

function track(keys: Array<[number, number]>, t: number): number {
  const c = clamp01(t);
  if (c <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (c <= t1) {
      return lerp(v0, v1, easeInOutCubic((c - t0) / Math.max(1e-5, t1 - t0)));
    }
  }
  return keys[keys.length - 1][1];
}

function blendRot(obj: THREE.Object3D | undefined, x: number, y: number, z: number, w: number) {
  if (!obj) return;
  obj.rotation.x = lerp(obj.rotation.x, x, w);
  obj.rotation.y = lerp(obj.rotation.y, y, w);
  obj.rotation.z = lerp(obj.rotation.z, z, w);
}

export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints,
  baseBodyY: number
) {
  const { body, upperBody, head, leftArm, rightArm, leftLeg, rightLeg } = joints;
  const t = clamp01(progress);
  const w = smoothstep(t / 0.14) * smoothstep((1 - t) / 0.18);

  const setLift = (amount: number) => {
    if (body) body.position.y = baseBodyY + Math.max(0, amount);
  };

  switch (actionId) {
    case "wave": {
      const raise = track([[0, 0], [0.22, 1], [0.8, 1], [1, 0]], t);
      const wag = Math.sin(t * Math.PI * 7) * 0.28 * raise;
      blendRot(rightArm, -2.65 * raise, 0, 0.45 * raise + wag, w);
      blendRot(leftArm, 0.08 * raise, 0, -0.12 * raise, w);
      blendRot(upperBody, 0, 0.1 * raise, 0.05 * raise, w);
      blendRot(head, -0.05 * raise, 0.12 * raise, -0.06 * raise, w);
      setLift(Math.sin(t * Math.PI) * 0.05);
      break;
    }

    case "dance": {
      const beat = t * Math.PI * 8;
      const half = beat * 0.5;
      const sway = Math.sin(half);
      const bounce = Math.abs(Math.sin(beat)) * 0.18 * w;
      setLift(bounce);
      blendRot(upperBody, 0.06 * Math.abs(Math.cos(beat)), sway * 0.28, sway * 0.1, w);
      blendRot(head, 0.08 * Math.sin(beat), -sway * 0.22, -sway * 0.1, w);
      blendRot(leftArm, -1.35 - Math.sin(beat) * 0.55, 0, -0.35 + Math.cos(half) * 0.22, w);
      blendRot(rightArm, -1.35 + Math.sin(beat) * 0.55, 0, 0.35 + Math.cos(half) * 0.22, w);
      blendRot(leftLeg, Math.sin(half) * 0.28, 0, 0, w);
      blendRot(rightLeg, -Math.sin(half) * 0.28, 0, 0, w);
      break;
    }
  }
}
