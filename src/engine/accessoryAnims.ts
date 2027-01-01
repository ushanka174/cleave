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
  wave: { id: "wave", label: "Wave", durationSec: 1.55 },
  tip_hat: { id: "tip_hat", label: "Tip Hat", durationSec: 1.25 },
  adjust_crown: { id: "adjust_crown", label: "Adjust Crown", durationSec: 1.35 },
  cast_spell: { id: "cast_spell", label: "Cast Spell", durationSec: 1.5 },
  halo_bless: { id: "halo_bless", label: "Float & Shine", durationSec: 1.75 },
  katana_slash: { id: "katana_slash", label: "Draw & Slash", durationSec: 1.1 },
  shield_guard: { id: "shield_guard", label: "Raise Guard", durationSec: 1.4 },
  wing_flap: { id: "wing_flap", label: "Flap Wings", durationSec: 1.65 },
  jetpack_boost: { id: "jetpack_boost", label: "Boost Jetpack", durationSec: 1.5 },
  cape_flourish: { id: "cape_flourish", label: "Heroic Sweep", durationSec: 1.4 },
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

// --- Easing & Keyframe Helpers ---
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
const easeOutBack = (t: number) => {
  const c = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};
const easeOutElasticSoft = (t: number) => {
  const c = clamp01(t);
  if (c === 0 || c === 1) return c;
  return Math.pow(2, -9 * c) * Math.sin((c * 8 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

/** Evaluates a keyframed scalar track `[time (0..1), value, easing?]` */
function sampleTrack(keys: Array<[number, number]>, t: number, ease = easeInOutCubic): number {
  const c = clamp01(t);
  if (c <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (c <= t1) {
      const local = (c - t0) / Math.max(1e-5, t1 - t0);
      return lerp(v0, v1, ease(local));
    }
  }
  return keys[keys.length - 1][1];
}

/** Smoothly blends a target rotation onto a joint without snapping */
function blendRot(obj: THREE.Object3D | undefined, x: number, y: number, z: number, w: number) {
  if (!obj) return;
  obj.rotation.x = lerp(obj.rotation.x, x, w);
  obj.rotation.y = lerp(obj.rotation.y, y, w);
  obj.rotation.z = lerp(obj.rotation.z, z, w);
}

export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints
) {
  const { body, upperBody, head, hatGroup, backGroup, leftArm, rightArm, leftLeg, rightLeg } = joints;
  const t = clamp01(progress);

  // Smooth entry/exit envelope so animations never pop in or out of walk/idle
  const envIn = smoothstep(t / 0.14);
  const envOut = smoothstep((1 - t) / 0.22);
  const w = envIn * envOut;

  switch (actionId) {
    case "wave": {
      const raise = sampleTrack([[0, 0], [0.22, 1], [0.82, 1], [1, 0]], t, easeOutBack);
      const wag = Math.sin(t * Math.PI * 7) * 0.28 * smoothstep((t - 0.15) / 0.15) * envOut;
      blendRot(rightArm, -2.45 * raise, 0, -0.35 * raise + wag, w);
      blendRot(leftArm, 0.1 * raise, 0, -0.14 * raise, w * 0.6);
      blendRot(head, -0.06 * raise, 0.12 * raise, 0.1 * raise, w);
      blendRot(upperBody, 0, 0.08 * raise, -0.05 * raise, w);
      if (body) body.position.y += Math.sin(t * Math.PI * 2) * 0.05 * w;
      break;
    }

    case "tip_hat": {
      // Anticipation nod -> crisp hat lift & tilt -> courteous bow -> settle
      const reach = sampleTrack([[0, 0], [0.28, 1], [0.72, 1], [1, 0]], t, easeOutBack);
      const tip = sampleTrack([[0, 0], [0.3, 0.4], [0.58, 1], [0.82, 0.6], [1, 0]], t, easeInOutCubic);
      blendRot(rightArm, -2.3 * reach, 0.18 * tip, 0.34 * reach, w);
      blendRot(leftArm, 0.15 * reach, 0, -0.18 * reach, w * 0.7);
      blendRot(upperBody, 0.14 * tip, -0.08 * tip, 0, w);
      blendRot(head, 0.26 * tip, -0.2 * tip, -0.08 * tip, w);
      if (hatGroup) {
        hatGroup.position.y = 0.42 * tip;
        hatGroup.position.z = 0.18 * tip;
        hatGroup.rotation.x = 0.42 * tip;
        hatGroup.rotation.z = -0.26 * tip;
      }
      break;
    }

    case "adjust_crown": {
      // Regal posture: both hands rise, crown lifts with gentle bounce, slight chin-up pride
      const hands = sampleTrack([[0, 0], [0.25, 1], [0.75, 1], [1, 0]], t, easeOutBack);
      const wiggle = Math.sin(t * Math.PI * 4) * 0.14 * smoothstep((t - 0.22) / 0.1) * envOut;
      blendRot(leftArm, -2.2 * hands, -0.15 * hands, -0.26 * hands, w);
      blendRot(rightArm, -2.2 * hands, 0.15 * hands, 0.26 * hands, w);
      blendRot(upperBody, -0.08 * hands, 0, 0, w);
      blendRot(head, -0.16 * hands, 0, wiggle * 0.4, w);
      if (hatGroup) {
        hatGroup.position.y = sampleTrack([[0, 0], [0.3, 0.36], [0.55, 0.26], [0.75, 0.32], [1, 0]], t, easeOutElasticSoft);
        hatGroup.rotation.z = wiggle * 1.4;
      }
      break;
    }

    case "cast_spell": {
      // Gather energy (crouch) -> dramatic arcane swirl -> release burst -> settle
      const crouch = sampleTrack([[0, 0], [0.22, 1], [0.45, -0.4], [0.8, 0], [1, 0]], t);
      const charge = sampleTrack([[0, 0], [0.25, 0.5], [0.55, 1], [0.82, 0.9], [1, 0]], t, easeOutBack);
      const swirl = Math.sin(t * Math.PI * 3) * 0.48 * w;
      if (body) body.position.y += -0.18 * crouch + 0.18 * Math.max(0, -crouch);
      blendRot(rightArm, -2.65 * charge, 0.2 * charge, swirl, w);
      blendRot(leftArm, -0.85 * charge, 0, -0.35 * charge, w);
      blendRot(upperBody, 0.18 * crouch - 0.16 * charge, swirl * 0.35, 0, w);
      blendRot(head, -0.15 * charge, swirl * 0.25, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.48 * charge + Math.sin(t * Math.PI * 6) * 0.06 * charge;
        hatGroup.rotation.y = easeInOutCubic(t) * Math.PI * 2;
        hatGroup.rotation.x = -0.22 * charge;
        const s = 1 + 0.12 * charge;
        hatGroup.scale.set(s, s, s);
      }
      break;
    }

    case "halo_bless": {
      // Graceful levitation with soft bob, open arms, expanding glowing halo
      const lift = sampleTrack([[0, 0], [0.28, 1], [0.76, 1], [1, 0]], t, easeInOutCubic);
      const bob = Math.sin(t * Math.PI * 4) * 0.08 * lift;
      if (body) body.position.y += 0.65 * lift + bob;
      blendRot(leftArm, -0.25 * lift, 0, -0.95 * lift, w);
      blendRot(rightArm, -0.25 * lift, 0, 0.95 * lift, w);
      blendRot(leftLeg, 0.22 * lift, 0, -0.12 * lift, w);
      blendRot(rightLeg, -0.12 * lift, 0, 0.12 * lift, w);
      blendRot(head, -0.2 * lift, 0, 0, w);
      if (hatGroup) {
        hatGroup.position.y = 0.56 * lift + bob * 0.8;
        hatGroup.rotation.y = t * Math.PI * 4;
        const s = 1 + 0.28 * lift;
        hatGroup.scale.set(s, s, s);
      }
      break;
    }

    case "katana_slash": {
      // 4-phase martial arts slash: reach back -> fast diagonal draw -> follow-through hold -> crisp sheathe
      const windup = sampleTrack([[0, 0], [0.24, 1], [0.42, 0.2], [0.7, 0], [1, 0]], t);
      const strike = sampleTrack([[0, 0], [0.26, 0], [0.42, 1], [0.72, 0.88], [1, 0]], t, easeOutBack);
      if (body) body.position.y += -0.16 * windup + 0.08 * strike;
      blendRot(upperBody, 0.1 * strike, -0.58 * windup + 0.78 * strike, 0, w);
      blendRot(rightArm, -2.75 * windup + 1.05 * strike, -0.35 * strike, 0.68 * strike - 0.3 * windup, w);
      blendRot(leftArm, -0.55 * strike, 0.25 * windup, -0.4 * strike, w);
      blendRot(head, 0.05 * windup, 0.32 * windup - 0.42 * strike, 0, w);
      blendRot(leftLeg, -0.28 * strike, 0, 0, w);
      blendRot(rightLeg, 0.28 * strike, 0, 0, w);
      if (backGroup) {
        const unsheathe = smoothstep(t / 0.28) * envOut;
        backGroup.position.x = -0.95 * unsheathe + 0.25 * strike;
        backGroup.position.y = 0.6 * windup - 0.1 * strike;
        backGroup.position.z = 1.25 * unsheathe;
        backGroup.rotation.z = -1.35 * windup + 2.55 * strike;
        backGroup.rotation.x = 0.92 * strike;
      }
      break;
    }

    case "shield_guard": {
      // Brace stance: legs widen, torso turns sideways, shield slams forward with recoil bounce
      const slam = sampleTrack([[0, 0], [0.22, 1], [0.78, 1], [1, 0]], t, easeOutBack);
      if (body) body.position.y += -0.14 * slam;
      blendRot(upperBody, 0.08 * slam, -0.34 * slam, 0, w);
      blendRot(leftArm, -1.55 * slam, 0.22 * slam, 0.52 * slam, w);
      blendRot(rightArm, 0.35 * slam, 0, 0.2 * slam, w);
      blendRot(leftLeg, -0.22 * slam, 0, -0.12 * slam, w);
      blendRot(rightLeg, 0.22 * slam, 0, 0.12 * slam, w);
      blendRot(head, 0.06 * slam, 0.26 * slam, 0, w);
      if (backGroup) {
        backGroup.position.x = 0.68 * slam;
        backGroup.position.y = 0.08 * slam;
        backGroup.position.z = 1.62 * slam;
        backGroup.rotation.y = 0.28 * slam;
        const s = 1 + 0.14 * slam;
        backGroup.scale.set(s, s, s);
      }
      break;
    }

    case "wing_flap": {
      // Crouch launch -> 3 powerful rhythmic wingbeats -> soft glide landing
      const crouch = sampleTrack([[0, 0], [0.16, 1], [0.3, 0], [1, 0]], t);
      const lift = sampleTrack([[0, 0], [0.14, 0], [0.36, 1], [0.72, 0.92], [1, 0]], t, easeInOutCubic);
      const beat = Math.sin(clamp01((t - 0.12) / 0.78) * Math.PI * 6);
      if (body) body.position.y += -0.22 * crouch + 0.95 * lift + beat * 0.12 * lift;
      blendRot(upperBody, 0.18 * lift + 0.08 * beat * lift, 0, 0, w);
      blendRot(leftArm, 0.2 * lift, 0, -1.05 * lift - 0.45 * beat * lift, w);
      blendRot(rightArm, 0.2 * lift, 0, 1.05 * lift + 0.45 * beat * lift, w);
      blendRot(leftLeg, 0.35 * lift, 0, -0.1 * lift, w);
      blendRot(rightLeg, 0.15 * lift, 0, 0.1 * lift, w);
      if (backGroup) {
        backGroup.position.y = 0.18 * lift;
        backGroup.rotation.x = 0.34 * beat * lift;
        backGroup.scale.set(1 + 0.32 * lift + 0.12 * beat * lift, 1 + 0.16 * lift, 1 + 0.26 * lift);
      }
      break;
    }

    case "jetpack_boost": {
      // Crouch ignition -> high-thrust surge with micro-shake -> smooth touchdown
      const crouch = sampleTrack([[0, 0], [0.18, 1], [0.3, 0], [1, 0]], t);
      const thrust = sampleTrack([[0, 0], [0.18, 0], [0.38, 1], [0.7, 0.95], [1, 0]], t, easeOutBack);
      const shake = Math.sin(t * Math.PI * 36) * 0.055 * thrust;
      if (body) body.position.y += -0.2 * crouch + 1.35 * thrust;
      blendRot(upperBody, 0.2 * crouch + 0.34 * thrust, 0, shake * 0.6, w);
      blendRot(leftArm, 0.78 * thrust, 0, -0.25 * thrust, w);
      blendRot(rightArm, 0.78 * thrust, 0, 0.25 * thrust, w);
      blendRot(leftLeg, 0.28 * thrust, 0, 0, w);
      blendRot(rightLeg, -0.18 * thrust, 0, 0, w);
      blendRot(head, -0.28 * thrust, 0, 0, w);
      if (backGroup) {
        backGroup.position.x = shake;
        backGroup.position.y = shake * 0.6;
        backGroup.scale.set(1 + 0.14 * thrust, 1 + 0.34 * thrust + Math.abs(shake) * 2, 1 + 0.2 * thrust);
      }
      break;
    }

    case "cape_flourish": {
      // Dramatic side turn + sweeping arm arc + billowing cape expansion
      const sweep = sampleTrack([[0, 0], [0.28, 1], [0.72, 1], [1, 0]], t, easeOutBack);
      const billow = Math.sin(t * Math.PI * 3) * 0.14 * sweep;
      blendRot(upperBody, -0.08 * sweep, -0.52 * sweep, 0.06 * sweep, w);
      blendRot(rightArm, -1.25 * sweep, -0.2 * sweep, -1.05 * sweep, w);
      blendRot(leftArm, 0.45 * sweep, 0, -0.35 * sweep, w);
      blendRot(head, -0.08 * sweep, 0.42 * sweep, 0, w);
      if (backGroup) {
        backGroup.rotation.x = 0.68 * sweep + billow;
        backGroup.rotation.z = -0.32 * sweep - billow * 0.6;
        backGroup.scale.set(1 + 0.28 * sweep, 1 + 0.14 * sweep, 1);
      }
      break;
    }
  }
}
