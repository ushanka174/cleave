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
  | "tip_hat"
  | "adjust_crown"
  | "cast_spell"
  | "halo_bless"
  | "katana_slash"
  | "shield_guard"
  | "wing_flap"
  | "jetpack_boost"
  | "cape_flourish";

export interface ActionSpec {
  id: AccessoryActionId;
  label: string;
  durationSec: number;
}

const ACTION_SPECS: Record<AccessoryActionId, ActionSpec> = {
  wave: { id: "wave", label: "Wave", durationSec: 1.45 },
  tip_hat: { id: "tip_hat", label: "Tip Hat", durationSec: 1.2 },
  adjust_crown: { id: "adjust_crown", label: "Adjust Crown", durationSec: 1.25 },
  cast_spell: { id: "cast_spell", label: "Cast Spell", durationSec: 1.4 },
  halo_bless: { id: "halo_bless", label: "Float & Shine", durationSec: 1.65 },
  katana_slash: { id: "katana_slash", label: "Draw & Slash", durationSec: 1.05 },
  shield_guard: { id: "shield_guard", label: "Raise Guard", durationSec: 1.25 },
  wing_flap: { id: "wing_flap", label: "Flap Wings", durationSec: 1.5 },
  jetpack_boost: { id: "jetpack_boost", label: "Boost Jetpack", durationSec: 1.35 },
  cape_flourish: { id: "cape_flourish", label: "Heroic Sweep", durationSec: 1.3 },
};

export function resolveAccessoryAction(hat?: string, back?: string): ActionSpec {
  switch (back) {
    case "katana":
      return ACTION_SPECS.katana_slash;
    case "shield":
      return ACTION_SPECS.shield_guard;
    case "wings":
    case "darkwings":
      return ACTION_SPECS.wing_flap;
    case "jetpack":
      return ACTION_SPECS.jetpack_boost;
    case "cape":
      return ACTION_SPECS.cape_flourish;
  }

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
  }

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

function sampleTrack(keys: Array<[number, number]>, t: number): number {
  const c = clamp01(t);
  if (c <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (c <= t1) {
      const local = (c - t0) / Math.max(1e-5, t1 - t0);
      return lerp(v0, v1, easeInOutCubic(local));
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
 * Coordinate convention (matching originalRig.ts):
 *   +Z = character forward, -Z = character back
 *   +X = character left,    -X = character right
 *   +Y = up (never push body.position.y below baseBodyY!)
 *
 * For back accessories at -Z, NEGATIVE rotation.x tilts them OUT/BACKWARD away from the torso.
 */
export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints,
  baseBodyY: number
) {
  const { body, upperBody, head, hatGroup, backGroup, leftArm, rightArm } = joints;
  const t = clamp01(progress);

  // Smooth entry/exit envelope
  const envIn = smoothstep(t / 0.16);
  const envOut = smoothstep((1 - t) / 0.22);
  const w = envIn * envOut;

  // Always start from exact ground height so player never sinks
  const setLift = (amount: number) => {
    if (body) body.position.y = baseBodyY + Math.max(0, amount);
  };

  switch (actionId) {
    case "wave": {
      const raise = sampleTrack([[0, 0], [0.22, 1], [0.8, 1], [1, 0]], t);
      const wag = Math.sin(t * Math.PI * 6) * 0.24 * w;
      blendRot(rightArm, -2.35 * raise, 0, -0.3 * raise + wag, w);
      blendRot(head, -0.05 * raise, 0.12 * raise, 0.08 * raise, w);
      blendRot(upperBody, 0, 0.08 * raise, 0, w);
      break;
    }

    case "tip_hat": {
      const reach = sampleTrack([[0, 0], [0.28, 1], [0.72, 1], [1, 0]], t);
      const tip = sampleTrack([[0, 0], [0.28, 0.5], [0.55, 1], [0.78, 0.6], [1, 0]], t);
      blendRot(rightArm, -2.2 * reach, 0.15 * tip, 0.28 * reach, w);
      blendRot(upperBody, 0.08 * tip, -0.06 * tip, 0, w);
      blendRot(head, 0.14 * tip, -0.14 * tip, 0, w);
      if (hatGroup) {
        // Lift UP first so brim clears the forehead, then tilt gently forward
        hatGroup.position.y = 0.26 * tip;
        hatGroup.position.z = 0.08 * tip;
        hatGroup.rotation.x = 0.2 * tip;
      }
      break;
    }

    case "adjust_crown": {
      const hands = sampleTrack([[0, 0], [0.26, 1], [0.74, 1], [1, 0]], t);
      const settle = Math.sin(t * Math.PI * 3) * 0.08 * w;
      blendRot(leftArm, -2.15 * hands, -0.12 * hands, -0.22 * hands, w);
      blendRot(rightArm, -2.15 * hands, 0.12 * hands, 0.22 * hands, w);
      blendRot(head, -0.1 * hands, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.22 * hands;
        hatGroup.rotation.z = settle;
      }
      break;
    }

    case "cast_spell": {
      const charge = sampleTrack([[0, 0], [0.28, 0.85], [0.55, 1], [0.8, 0.8], [1, 0]], t);
      const swirl = Math.sin(t * Math.PI * 3) * 0.32 * w;
      blendRot(rightArm, -2.45 * charge, 0.12 * charge, swirl, w);
      blendRot(leftArm, -0.75 * charge, 0, -0.28 * charge, w);
      blendRot(upperBody, -0.1 * charge, swirl * 0.25, 0, w);
      blendRot(head, -0.1 * charge, swirl * 0.2, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.28 * charge;
        hatGroup.rotation.y = easeInOutCubic(t) * Math.PI * 2;
      }
      break;
    }

    case "halo_bless": {
      const lift = sampleTrack([[0, 0], [0.28, 1], [0.74, 1], [1, 0]], t);
      const bob = Math.sin(t * Math.PI * 4) * 0.06 * lift;
      setLift(0.55 * lift + Math.max(0, bob));
      blendRot(leftArm, -0.18 * lift, 0, -0.75 * lift, w);
      blendRot(rightArm, -0.18 * lift, 0, 0.75 * lift, w);
      blendRot(head, -0.14 * lift, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.32 * lift;
        hatGroup.rotation.y = t * Math.PI * 4;
      }
      break;
    }

    case "katana_slash": {
      // Clean heroic stance: hand reaches to grip, torso twists, subtle swing outward
      const reach = sampleTrack([[0, 0], [0.28, 1], [0.65, 0.85], [1, 0]], t);
      const twist = sampleTrack([[0, 0], [0.26, -0.35], [0.5, 0.45], [0.78, 0.2], [1, 0]], t);
      blendRot(upperBody, 0, twist, 0, w);
      blendRot(rightArm, -2.35 * reach, -0.2 * reach, 0.35 * reach, w);
      blendRot(leftArm, -0.45 * reach, 0, -0.22 * reach, w);
      blendRot(head, 0, -twist * 0.6, 0, w);
      if (backGroup) {
        // Keep clearly behind torso (-Z), never clipping inside chest
        backGroup.position.z = -0.12 * reach;
        backGroup.rotation.z = 0.22 * twist;
      }
      break;
    }

    case "shield_guard": {
      // Defensive brace: left arm raises, subtle torso turn, shield shifts slightly outward
      const brace = sampleTrack([[0, 0], [0.24, 1], [0.76, 1], [1, 0]], t);
      blendRot(upperBody, 0.04 * brace, -0.25 * brace, 0, w);
      blendRot(leftArm, -1.4 * brace, 0.15 * brace, 0.35 * brace, w);
      blendRot(rightArm, 0.2 * brace, 0, 0.12 * brace, w);
      blendRot(head, 0, 0.2 * brace, 0, w);
      if (backGroup) {
        backGroup.position.z = -0.1 * brace;
        backGroup.rotation.x = -0.12 * brace;
      }
      break;
    }

    case "wing_flap": {
      // Smooth upward hover + crisp backward wingbeats (negative X keeps wings behind torso)
      const lift = sampleTrack([[0, 0], [0.22, 1], [0.74, 1], [1, 0]], t);
      const beat = Math.sin(t * Math.PI * 5);
      setLift(0.75 * lift + Math.max(0, beat * 0.1 * lift));
      blendRot(upperBody, 0.1 * lift, 0, 0, w);
      blendRot(leftArm, 0.1 * lift, 0, -0.85 * lift - 0.25 * beat * lift, w);
      blendRot(rightArm, 0.1 * lift, 0, 0.85 * lift + 0.25 * beat * lift, w);
      if (backGroup) {
        backGroup.position.z = -0.1 * lift;
        backGroup.rotation.x = -0.18 * lift + beat * 0.12 * lift;
      }
      break;
    }

    case "jetpack_boost": {
      // Smooth takeoff hover + subtle engine vibration (no distorted non-uniform scaling)
      const thrust = sampleTrack([[0, 0], [0.22, 1], [0.72, 1], [1, 0]], t);
      const shake = Math.sin(t * Math.PI * 32) * 0.03 * thrust;
      setLift(0.95 * thrust);
      blendRot(upperBody, 0.16 * thrust, 0, shake * 0.5, w);
      blendRot(leftArm, 0.55 * thrust, 0, -0.18 * thrust, w);
      blendRot(rightArm, 0.55 * thrust, 0, 0.18 * thrust, w);
      blendRot(head, -0.12 * thrust, 0, 0, w);
      if (backGroup) {
        backGroup.position.x = shake;
        backGroup.position.z = -0.06 * thrust;
      }
      break;
    }

    case "cape_flourish": {
      // Heroic pose: chest turns, arm sweeps out, cape billows BACKWARD (-Z, negative rotation.x!)
      const sweep = sampleTrack([[0, 0], [0.26, 1], [0.74, 1], [1, 0]], t);
      const ripple = Math.sin(t * Math.PI * 3) * 0.08 * sweep;
      blendRot(upperBody, -0.05 * sweep, -0.35 * sweep, 0, w);
      blendRot(rightArm, -1.05 * sweep, -0.15 * sweep, -0.85 * sweep, w);
      blendRot(leftArm, 0.3 * sweep, 0, -0.25 * sweep, w);
      blendRot(head, -0.05 * sweep, 0.28 * sweep, 0, w);
      if (backGroup) {
        // NEGATIVE rotation.x pushes the cape BACK away from the torso, zero clipping!
        backGroup.position.z = -0.14 * sweep;
        backGroup.rotation.x = -0.32 * sweep + ripple;
        backGroup.rotation.z = 0.12 * sweep;
      }
      break;
    }
  }
}
