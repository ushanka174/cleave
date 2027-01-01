import type * as THREE from "three";
import { createOriginalRig, type OriginalRigInstance } from "./originalRig";
import type { AvatarSkin } from "./playerRig";
import {
  applyAccessoryPose,
  getEmoteSpec,
  resetAccessoryGroups,
  resolveAccessoryAction,
  type AccessoryActionId,
  type ActionSpec,
} from "./accessoryAnims";

export interface EnhancedRigInstance extends OriginalRigInstance {
  action: ActionSpec;
  triggerAction: () => void;
  triggerEmote: (id: AccessoryActionId) => void;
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

  const baseBodyY = body ? body.position.y : 2;
  let activeSpec: ActionSpec = action;
  let actionElapsed = -1;

  const startSpec = (spec: ActionSpec) => {
    activeSpec = spec;
    actionElapsed = 0;
  };

  return {
    root: orig.root,
    action,
    triggerAction: () => startSpec(action),
    triggerEmote: (id: AccessoryActionId) => startSpec(getEmoteSpec(id)),
    updateAnimation: (dt, speed, grounded, vx, vz, vy, yaw) => {
      if (body) body.position.y = baseBodyY;
      resetAccessoryGroups(hatGroup, backGroup);

      orig.updateAnimation(dt, speed, grounded, vx, vz, vy, yaw);

      if (actionElapsed >= 0) {
        actionElapsed += dt;
        const progress = actionElapsed / activeSpec.durationSec;
        if (progress >= 1) {
          actionElapsed = -1;
          if (body) body.position.y = baseBodyY;
          resetAccessoryGroups(hatGroup, backGroup);
        } else {
          applyAccessoryPose(
            activeSpec.id,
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
