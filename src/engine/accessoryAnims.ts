import type * as THREE from "three";

export interface AccessoryJoints {
  body?: THREE.Object3D;
  upperBody?: THREE.Object3D;
  head?: THREE.Object3D;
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
  wave: { id: "wave", label: "Wave", durationSec: 1.4 },
  tip_hat: { id: "tip_hat", label: "Tip Hat", durationSec: 1.1 },
  adjust_crown: { id: "adjust_crown", label: "Adjust Crown", durationSec: 1.2 },
  cast_spell: { id: "cast_spell", label: "Cast Spell", durationSec: 1.3 },
  halo_bless: { id: "halo_bless", label: "Float & Shine", durationSec: 1.6 },
  katana_slash: { id: "katana_slash", label: "Draw & Slash", durationSec: 0.9 },
  shield_guard: { id: "shield_guard", label: "Raise Guard", durationSec: 1.2 },
  wing_flap: { id: "wing_flap", label: "Flap Wings", durationSec: 1.5 },
  jetpack_boost: { id: "jetpack_boost", label: "Boost Jetpack", durationSec: 1.3 },
  cape_flourish: { id: "cape_flourish", label: "Heroic Sweep", durationSec: 1.2 },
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

export function applyAccessoryPose(
  actionId: AccessoryActionId,
  progress: number,
  joints: AccessoryJoints
) {
  const { body, upperBody, head, leftArm, rightArm } = joints;
  const bell = Math.sin(progress * Math.PI); // 0 -> 1 -> 0

  switch (actionId) {
    case "wave": {
      if (rightArm) {
        rightArm.rotation.x = -2.4 * bell;
        rightArm.rotation.z = -0.35 * bell + Math.sin(progress * Math.PI * 6) * 0.25 * bell;
      }
      if (head) head.rotation.z = 0.08 * bell;
      break;
    }
    case "tip_hat": {
      if (rightArm) {
        rightArm.rotation.x = -2.25 * bell;
        rightArm.rotation.z = 0.35 * bell;
      }
      if (head) {
        head.rotation.x = 0.22 * bell;
        head.rotation.y = -0.18 * bell;
      }
      break;
    }
    case "adjust_crown": {
      if (leftArm) {
        leftArm.rotation.x = -2.15 * bell;
        leftArm.rotation.z = -0.25 * bell;
      }
      if (rightArm) {
        rightArm.rotation.x = -2.15 * bell;
        rightArm.rotation.z = 0.25 * bell;
      }
      if (head) head.rotation.x = -0.14 * bell;
      break;
    }
    case "cast_spell": {
      if (rightArm) {
        rightArm.rotation.x = -2.6 * bell;
        rightArm.rotation.z = -0.45 * Math.sin(progress * Math.PI * 2);
      }
      if (upperBody) upperBody.rotation.x = -0.14 * bell;
      if (leftArm) leftArm.rotation.x = -0.5 * bell;
      break;
    }
    case "halo_bless": {
      if (body) body.position.y += 0.45 * bell;
      if (leftArm) leftArm.rotation.z = -0.85 * bell;
      if (rightArm) rightArm.rotation.z = 0.85 * bell;
      if (head) head.rotation.x = -0.18 * bell;
      break;
    }
    case "katana_slash": {
      // Quick draw over shoulder then forward diagonal slash
      const slash = Math.sin(Math.min(1, progress * 1.3) * Math.PI);
      if (rightArm) {
        rightArm.rotation.x = progress < 0.35 ? -2.7 * (progress / 0.35) : -2.7 + 3.4 * ((progress - 0.35) / 0.65);
        rightArm.rotation.z = 0.55 * slash;
      }
      if (upperBody) upperBody.rotation.y = (progress < 0.35 ? -0.45 : 0.65) * bell;
      break;
    }
    case "shield_guard": {
      if (leftArm) {
        leftArm.rotation.x = -1.45 * bell;
        leftArm.rotation.z = 0.45 * bell;
      }
      if (upperBody) upperBody.rotation.y = -0.25 * bell;
      if (rightArm) rightArm.rotation.x = 0.3 * bell;
      break;
    }
    case "wing_flap": {
      const flap = Math.sin(progress * Math.PI * 4);
      if (body) body.position.y += 0.6 * bell;
      if (leftArm) leftArm.rotation.z = -1.1 - 0.5 * flap * bell;
      if (rightArm) rightArm.rotation.z = 1.1 + 0.5 * flap * bell;
      break;
    }
    case "jetpack_boost": {
      if (body) body.position.y += 0.85 * bell;
      if (upperBody) upperBody.rotation.x = 0.28 * bell;
      if (leftArm) leftArm.rotation.x = 0.65 * bell;
      if (rightArm) rightArm.rotation.x = 0.65 * bell;
      break;
    }
    case "cape_flourish": {
      if (rightArm) {
        rightArm.rotation.x = -1.2 * bell;
        rightArm.rotation.z = -0.95 * bell;
      }
      if (leftArm) leftArm.rotation.x = 0.45 * bell;
      if (upperBody) upperBody.rotation.y = -0.45 * bell;
      break;
    }
  }
}
