import type * as THREE from "three";
import { createOriginalRig, type OriginalRigInstance } from "./originalRig";
import type { AvatarSkin } from "./playerRig";
import {
  applyAccessoryPose,
  resetAccessoryGroups,
  resolveAccessoryAction,
  type ActionSpec,
} from "./accessoryAnims";

export interface EnhancedRigInstance extends OriginalRigInstance {
  action: ActionSpec;
  triggerAction: () => void;
}

export function createEnhancedRig(skin: AvatarSkin): EnhancedRigInstance {
  const orig = createOriginalRig(skin);
  const action = resolveAccessoryAction(skin.hat, skin.back);

  const body = orig.root.children[0] as THREE.Object3D | undefined;
  const upperBody = body?.children[0];
  const backGroup = upperBody?.children[1];
  const head = upperBody?.children[2];
  const hatGroup = head?.children[2];
  const leftArm = upperBody?.children[3];
  const rightArm = upperBody?.children[4];
  const leftLeg = body?.children[1];
  const rightLeg = body?.children[2];

  // Lock exact starting ground height so body.position.y can NEVER drift downward
  const baseBodyY = body ? body.position.y : 2;
  let actionElapsed = -1;

  return {
    root: orig.root,
    action,
    triggerAction: () => {
      actionElapsed = 0;
    },
    updateAnimation: (dt, speed, grounded, vx, vz, vy, yaw) => {
      if (body) body.position.y = baseBodyY;
      resetAccessoryGroups(hatGroup, backGroup);

      orig.updateAnimation(dt, speed, grounded, vx, vz, vy, yaw);

      if (actionElapsed >= 0) {
        actionElapsed += dt;
        const progress = actionElapsed / action.durationSec;
        if (progress >= 1) {
          actionElapsed = -1;
          if (body) body.position.y = baseBodyY;
          resetAccessoryGroups(hatGroup, backGroup);
        } else {
          applyAccessoryPose(
            action.id,
            progress,
            {
              body,
              upperBody,
              head,
              hatGroup,
              backGroup,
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
    dispose: () => orig.dispose(),
  };
}
