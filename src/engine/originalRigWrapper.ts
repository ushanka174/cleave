import type * as THREE from "three";
import { createOriginalRig, type OriginalRigInstance } from "./originalRig";
import type { AvatarSkin } from "./playerRig";
import {
  applyAccessoryPose,
  resolveAccessoryAction,
  type ActionSpec,
} from "./accessoryAnims";

export interface EnhancedRigInstance extends OriginalRigInstance {
  action: ActionSpec;
  triggerAction: () => void;
}

/**
 * Wraps `createOriginalRig` so all hats, back accessories, faces, and procedural
 * animations stay intact while adding triggerable accessory interactions (E key / preview button).
 */
export function createEnhancedRig(skin: AvatarSkin): EnhancedRigInstance {
  const orig = createOriginalRig(skin);
  const action = resolveAccessoryAction(skin.hat, skin.back);

  const body = orig.root.children[0] as THREE.Object3D | undefined;
  const upperBody = body?.children[0];
  const head = upperBody?.children[2];
  const leftArm = upperBody?.children[3];
  const rightArm = upperBody?.children[4];
  const leftLeg = body?.children[1];
  const rightLeg = body?.children[2];

  let actionElapsed = -1;

  return {
    root: orig.root,
    action,
    triggerAction: () => {
      actionElapsed = 0;
    },
    updateAnimation: (dt, speed, grounded, vx, vz, vy, yaw) => {
      // Run full original procedural animation first
      orig.updateAnimation(dt, speed, grounded, vx, vz, vy, yaw);

      // Layer triggerable accessory interaction on top when active
      if (actionElapsed >= 0) {
        actionElapsed += dt;
        const progress = actionElapsed / action.durationSec;
        if (progress >= 1) {
          actionElapsed = -1;
        } else {
          applyAccessoryPose(action.id, progress, {
            body,
            upperBody,
            head,
            leftArm,
            rightArm,
            leftLeg,
            rightLeg,
          });
        }
      }
    },
    dispose: () => orig.dispose(),
  };
}
