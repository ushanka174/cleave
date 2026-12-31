import type * as THREE from "three";
import type { AvatarSkin } from "./playerRig";

export interface OriginalRigInstance {
  root: THREE.Group;
  updateAnimation: (
    dt: number,
    speed: number,
    grounded: boolean,
    vx?: number,
    vz?: number,
    vy?: number,
    yaw?: number
  ) => void;
  dispose: () => void;
}

export function createOriginalRig(skin: AvatarSkin): OriginalRigInstance;
