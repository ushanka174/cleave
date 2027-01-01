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

export type AccessoryActionId =
  | "wave"
  | "dance"
  | "tip_hat"
  | "adjust_crown"
  | "cast_spell"
  | "halo_bless";

export interface ActionSpec {
  id: AccessoryActionId;
  label: string;
  durationSec: number;
}

const ACTION_SPECS: Record<AccessoryActionId, ActionSpec> = {
  wave: { id: "wave", label: "Wave", durationSec: 1.55 },
  dance: { id: "dance", label: "Dance", durationSec: 3.0 },
  tip_hat: { id: "tip_hat", label: "Tip Hat", durationSec: 1.4 },
  adjust_crown: { id: "adjust_crown", label: "Adjust Crown", durationSec: 1.5 },
  cast_spell: { id: "cast_spell", label: "Tip Wizard Hat", durationSec: 1.65 },
  halo_bless: { id: "halo_bless", label: "Adjust Halo", durationSec: 1.6 },
};

export function getEmoteSpec(id: AccessoryActionId): ActionSpec {
  return ACTION_SPECS[id];
}

// Hat-only accessory animations (back accessory emotes removed by request)
export function resolveAccessoryAction(hat?: string, _back?: string): ActionSpec {
  switch (hat) {
    case "wizard":
      return ACTION_SPECS.cast_spell;
    case "crown":
      return ACTION_SPECS.adjust_crown;
    case "halo":
      return ACTION_SPECS.halo_bless;
    case "tophat":
    case "cap":
    case "hood":
    case "winghelm":
    case "bandana":
    case "horns":
      return ACTION_SPECS.tip_hat;
    default:
      return ACTION_SPECS.wave;
  }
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

// --- Easing & Track Helpers ---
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

/**
 * Verified Three.js XYZ Euler hand-contact math for `originalRig.ts`:
 *   +Z = forward, +X = character LEFT, -X = character RIGHT
 *   rightArm shoulder: (-1.5, 0.5, 0), leftArm shoulder: (+1.5, 0.5, 0), arm length ≈ 1.75
 *   Head center: (0, 1.5, 0), hat brim: y ≈ 1.85..2.05, x ≈ ±0.65, z ≈ +0.55..+0.75
 *   -> When arm is raised past horizontal (rx ≈ -2.65..-2.95):
 *      rightArm rz < 0 (-0.52..-0.60) angles hand INWARD to touch right brim (-0.67, 1.85, 0.75)
 *      leftArm  rz > 0 (+0.52..+0.60) angles hand INWARD to touch left brim  (+0.67, 1.85, 0.75)
 *   -> body.position.y >= baseBodyY ALWAYS (zero ground sinking).
 */
export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints,
  baseBodyY: number
) {
  const { body, upperBody, head, hatGroup, leftArm, rightArm, leftLeg, rightLeg } = joints;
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

    case "tip_hat": {
      // Right hand physically grabs the front-right hat brim (-0.67, 1.85, 0.75) and tips it
      const reach = track([[0, 0], [0.24, 1], [0.76, 1], [1, 0]], t);
      const tip = track([[0, 0], [0.28, 0], [0.52, 1], [0.74, 0.2], [1, 0]], t);
      // Slight pull-down motion while tipping so hand & brim stay locked together
      blendRot(rightArm, -2.72 * reach + 0.16 * tip, 0, -0.56 * reach, w);
      blendRot(leftArm, 0.1 * reach, 0, 0.14 * reach, w);
      blendRot(upperBody, 0.08 * tip, -0.06 * tip, 0, w);
      blendRot(head, 0.14 * tip, -0.1 * tip, 0.04 * tip, w);
      if (hatGroup) {
        hatGroup.position.y = 0.08 * tip;
        hatGroup.position.z = 0.1 * tip;
        hatGroup.rotation.x = 0.22 * tip;
        hatGroup.rotation.z = -0.08 * tip;
      }
      break;
    }

    case "adjust_crown": {
      // Both hands reach up & INWARD to grip both sides of the crown (±0.67, 1.9, 0.65) and level it
      const grab = track([[0, 0], [0.24, 1], [0.78, 1], [1, 0]], t);
      const wiggle = Math.sin(t * Math.PI * 4) * 0.08 * track([[0, 0], [0.3, 1], [0.7, 1], [1, 0]], t);
      blendRot(rightArm, -2.8 * grab + wiggle * 0.5, 0, -0.52 * grab, w);
      blendRot(leftArm, -2.8 * grab - wiggle * 0.5, 0, 0.52 * grab, w);
      blendRot(upperBody, -0.04 * grab, 0, wiggle * 0.15, w);
      blendRot(head, -0.06 * grab, 0, wiggle * 0.35, w);
      if (hatGroup) {
        hatGroup.position.y = 0.06 * grab;
        hatGroup.rotation.z = wiggle * 1.4;
      }
      break;
    }

    case "cast_spell": {
      // Right hand reaches up & touches the wizard hat brim (-0.6, 1.9, 0.65) while left arm gestures out
      const hold = track([[0, 0], [0.22, 1], [0.78, 1], [1, 0]], t);
      const tug = track([[0, 0], [0.28, 0.2], [0.5, 1], [0.72, 0.15], [1, 0]], t);
      const swirl = Math.sin(t * Math.PI * 4) * 0.2 * hold;
      blendRot(rightArm, -2.76 * hold + 0.12 * tug, 0, -0.58 * hold, w);
      blendRot(leftArm, -1.2 * hold, 0, 0.32 * hold + swirl, w);
      blendRot(upperBody, -0.06 * hold, -0.14 * tug + swirl * 0.3, 0, w);
      blendRot(head, -0.08 * hold + 0.1 * tug, -0.1 * tug, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.09 * tug;
        hatGroup.position.z = 0.06 * tug;
        hatGroup.rotation.x = 0.18 * tug;
        hatGroup.rotation.y = Math.sin(t * Math.PI * 2) * 0.18 * tug;
      }
      break;
    }

    case "halo_bless": {
      // Both hands reach high & INWARD to steady the glowing halo (±0.65, 2.05, 0.45)
      const reach = track([[0, 0], [0.24, 1], [0.76, 1], [1, 0]], t);
      const spin = easeInOutCubic(t) * Math.PI * 2;
      setLift(Math.sin(t * Math.PI) * 0.16 * w);
      blendRot(rightArm, -2.92 * reach, 0, -0.48 * reach, w);
      blendRot(leftArm, -2.92 * reach, 0, 0.48 * reach, w);
      blendRot(upperBody, -0.04 * reach, 0, 0, w);
      blendRot(head, -0.08 * reach, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.12 * reach;
        hatGroup.rotation.y = spin;
      }
      break;
    }
  }
}
