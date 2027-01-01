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
  wave: { id: "wave", label: "Wave", durationSec: 1.55 },
  dance: { id: "dance", label: "Dance", durationSec: 3.0 },
  tip_hat: { id: "tip_hat", label: "Tip Hat", durationSec: 1.25 },
  adjust_crown: { id: "adjust_crown", label: "Adjust Crown", durationSec: 1.35 },
  cast_spell: { id: "cast_spell", label: "Cast Spell", durationSec: 1.5 },
  halo_bless: { id: "halo_bless", label: "Float & Shine", durationSec: 1.75 },
  katana_slash: { id: "katana_slash", label: "Draw & Slash", durationSec: 1.15 },
  shield_guard: { id: "shield_guard", label: "Raise Guard", durationSec: 1.35 },
  wing_flap: { id: "wing_flap", label: "Flap Wings", durationSec: 1.65 },
  jetpack_boost: { id: "jetpack_boost", label: "Boost Jetpack", durationSec: 1.5 },
  cape_flourish: { id: "cape_flourish", label: "Heroic Sweep", durationSec: 1.45 },
};

export function getEmoteSpec(id: AccessoryActionId): ActionSpec {
  return ACTION_SPECS[id];
}

export function resolveAccessoryAction(hat?: string, back?: string): ActionSpec {
  // Hat animations always take priority over back accessories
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
 * VERIFIED coordinate convention matching `originalRig.ts`:
 *   +Z = character forward,  -Z = character back
 *   +X = character LEFT,     -X = character RIGHT
 *   leftArm.rotation.z  > 0  = lifts OUT to the left  (away from torso)
 *   rightArm.rotation.z < 0  = lifts OUT to the right (away from torso)
 *   arm.rotation.x      < 0  = swings FORWARD / UP
 *   arm.rotation.x      > 0  = swings BACKWARD
 *   body.position.y          >= baseBodyY ALWAYS (zero ground sinking!)
 */
export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints,
  baseBodyY: number
) {
  const { body, upperBody, head, hatGroup, leftArm, rightArm, leftLeg, rightLeg } = joints;
  const t = clamp01(progress);

  // Smooth entry/exit blend envelope so emotes blend seamlessly into walk/idle/run
  const w = smoothstep(t / 0.14) * smoothstep((1 - t) / 0.2);
  const setLift = (amount: number) => {
    if (body) body.position.y = baseBodyY + Math.max(0, amount);
  };

  switch (actionId) {
    case "wave": {
      // Friendly overhead wave: right arm lifts UP & OUT (-Z), waves side to side, subtle torso tilt
      const raise = track([[0, 0], [0.22, 1], [0.8, 1], [1, 0]], t);
      const wag = Math.sin(t * Math.PI * 7) * 0.3 * raise;
      blendRot(rightArm, -2.65 * raise, 0, -0.45 * raise + wag, w);
      blendRot(leftArm, 0.08 * raise, 0, 0.18 * raise, w);
      blendRot(upperBody, 0, 0.1 * raise, 0.06 * raise, w);
      blendRot(head, -0.06 * raise, 0.14 * raise, -0.08 * raise, w);
      setLift(Math.sin(t * Math.PI) * 0.06);
      break;
    }

    case "dance": {
      // Upbeat two-step dance: crisp alternating arm pumps OUTWARD, hip/torso groove, clean bounce
      const beat = t * Math.PI * 8;
      const half = beat * 0.5;
      const sway = Math.sin(half);
      const bounce = Math.abs(Math.sin(beat)) * 0.18 * w;
      setLift(bounce);

      blendRot(upperBody, 0.06 * Math.abs(Math.cos(beat)), sway * 0.28, sway * 0.1, w);
      blendRot(head, 0.08 * Math.sin(beat), -sway * 0.22, -sway * 0.1, w);
      blendRot(leftArm, -1.35 - Math.sin(beat) * 0.55, 0, 0.55 + Math.cos(half) * 0.25, w);
      blendRot(rightArm, -1.35 + Math.sin(beat) * 0.55, 0, -0.55 + Math.cos(half) * 0.25, w);
      blendRot(leftLeg, Math.sin(half) * 0.28, 0, 0, w);
      blendRot(rightLeg, -Math.sin(half) * 0.28, 0, 0, w);
      break;
    }

    case "tip_hat": {
      // Right hand reaches up cleanly to brim while hat lifts UP first, then tips gently forward
      const reach = track([[0, 0], [0.28, 1], [0.72, 1], [1, 0]], t);
      const tip = track([[0, 0], [0.3, 0.45], [0.55, 1], [0.8, 0.5], [1, 0]], t);
      blendRot(rightArm, -2.35 * reach, 0, -0.24 * reach, w);
      blendRot(leftArm, 0.12 * reach, 0, 0.2 * reach, w);
      blendRot(upperBody, 0.08 * tip, -0.06 * tip, 0, w);
      blendRot(head, 0.12 * tip, -0.14 * tip, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.24 * tip;
        hatGroup.position.z = 0.08 * tip;
        hatGroup.rotation.x = 0.18 * tip;
      }
      break;
    }

    case "adjust_crown": {
      // Both hands rise OUTWARD to straighten crown; crown lifts cleanly and levels out
      const hands = track([[0, 0], [0.25, 1], [0.75, 1], [1, 0]], t);
      const nudge = Math.sin(t * Math.PI * 3) * 0.08 * hands;
      blendRot(leftArm, -2.25 * hands, 0, 0.28 * hands, w);
      blendRot(rightArm, -2.25 * hands, 0, -0.28 * hands, w);
      blendRot(upperBody, -0.06 * hands, 0, 0, w);
      blendRot(head, -0.1 * hands, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.2 * hands;
        hatGroup.rotation.z = nudge;
      }
      break;
    }

    case "cast_spell": {
      // Arcane raise: right arm sweeps skyward, left arm balances OUT, hat levitates & spins
      const charge = track([[0, 0], [0.28, 0.85], [0.56, 1], [0.8, 0.85], [1, 0]], t);
      const arc = Math.sin(t * Math.PI * 3) * 0.28 * charge;
      blendRot(rightArm, -2.55 * charge, 0, -0.35 * charge + arc, w);
      blendRot(leftArm, -0.95 * charge, 0, 0.42 * charge, w);
      blendRot(upperBody, -0.1 * charge, arc * 0.35, 0, w);
      blendRot(head, -0.12 * charge, arc * 0.2, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.3 * charge;
        hatGroup.rotation.y = easeInOutCubic(t) * Math.PI * 2;
      }
      break;
    }

    case "halo_bless": {
      // Smooth levitation, arms opened gracefully OUTWARD, halo rises & rotates cleanly
      const lift = track([[0, 0], [0.28, 1], [0.74, 1], [1, 0]], t);
      const bob = Math.sin(t * Math.PI * 4) * 0.06 * lift;
      setLift(0.55 * lift + Math.max(0, bob));
      blendRot(leftArm, -0.2 * lift, 0, 0.85 * lift, w);
      blendRot(rightArm, -0.2 * lift, 0, -0.85 * lift, w);
      blendRot(leftLeg, 0.16 * lift, 0, 0, w);
      blendRot(rightLeg, -0.1 * lift, 0, 0, w);
      blendRot(head, -0.14 * lift, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.34 * lift;
        hatGroup.rotation.y = t * Math.PI * 4;
      }
      break;
    }

    case "katana_slash": {
      // Crisp samurai reach & follow-through slash (katana stays cleanly mounted, zero chest clip)
      const windup = track([[0, 0], [0.28, 1], [0.46, 0.15], [0.75, 0], [1, 0]], t);
      const strike = track([[0, 0], [0.3, 0], [0.48, 1], [0.78, 0.82], [1, 0]], t);
      blendRot(upperBody, 0.08 * strike, -0.45 * windup + 0.55 * strike, 0, w);
      blendRot(rightArm, -2.55 * windup - 0.85 * strike, 0, -0.35 * windup - 0.55 * strike, w);
      blendRot(leftArm, -0.45 * strike, 0, 0.3 * strike, w);
      blendRot(head, 0, 0.3 * windup - 0.35 * strike, 0, w);
      blendRot(leftLeg, -0.22 * strike, 0, 0, w);
      blendRot(rightLeg, 0.22 * strike, 0, 0, w);
      break;
    }

    case "shield_guard": {
      // Clean defensive stance: torso angled, left arm braces forward, legs planted
      const brace = track([[0, 0], [0.22, 1], [0.78, 1], [1, 0]], t);
      blendRot(upperBody, 0.06 * brace, -0.28 * brace, 0, w);
      blendRot(leftArm, -1.45 * brace, 0, 0.38 * brace, w);
      blendRot(rightArm, 0.28 * brace, 0, -0.22 * brace, w);
      blendRot(head, 0, 0.2 * brace, 0, w);
      blendRot(leftLeg, -0.18 * brace, 0, 0, w);
      blendRot(rightLeg, 0.18 * brace, 0, 0, w);
      break;
    }

    case "wing_flap": {
      // Smooth aerial hover with outward arms synced to wingbeats (zero torso clipping)
      const lift = track([[0, 0], [0.24, 1], [0.74, 1], [1, 0]], t);
      const beat = Math.sin(t * Math.PI * 5);
      setLift(0.75 * lift + Math.max(0, beat * 0.12 * lift));
      blendRot(upperBody, 0.12 * lift, 0, 0, w);
      blendRot(leftArm, 0.12 * lift, 0, 0.9 * lift + 0.28 * beat * lift, w);
      blendRot(rightArm, 0.12 * lift, 0, -0.9 * lift - 0.28 * beat * lift, w);
      blendRot(leftLeg, 0.24 * lift, 0, 0, w);
      blendRot(rightLeg, 0.08 * lift, 0, 0, w);
      break;
    }

    case "jetpack_boost": {
      // Smooth upward hover thrust: leaning forward slightly, arms swept back & OUT
      const thrust = track([[0, 0], [0.22, 1], [0.72, 1], [1, 0]], t);
      setLift(1.0 * thrust);
      blendRot(upperBody, 0.2 * thrust, 0, 0, w);
      blendRot(leftArm, 0.65 * thrust, 0, 0.24 * thrust, w);
      blendRot(rightArm, 0.65 * thrust, 0, -0.24 * thrust, w);
      blendRot(leftLeg, 0.22 * thrust, 0, 0, w);
      blendRot(rightLeg, -0.12 * thrust, 0, 0, w);
      blendRot(head, -0.16 * thrust, 0, 0, w);
      break;
    }

    case "cape_flourish": {
      // Regal hero pose: chest turns, right arm sweeps cleanly OUT to the side, zero cape clip!
      const sweep = track([[0, 0], [0.26, 1], [0.74, 1], [1, 0]], t);
      blendRot(upperBody, -0.06 * sweep, -0.35 * sweep, 0, w);
      blendRot(rightArm, -1.15 * sweep, 0, -0.95 * sweep, w);
      blendRot(leftArm, 0.28 * sweep, 0, 0.3 * sweep, w);
      blendRot(head, -0.06 * sweep, 0.28 * sweep, 0, w);
      break;
    }
  }
}
