import * as THREE from "three";
import { getBaseStudTexture, makeSpawnTexture } from "./originalTextures";
import type { SceneData } from "@/types/scene";

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface LoadedWorld {
  colliders: BoxCollider[];
  spawnPoint: THREE.Vector3;
  dispose: () => void;
}

export function loadSceneObjects(scene: THREE.Scene, data: SceneData): LoadedWorld {
  const colliders: BoxCollider[] = [];
  const spawnPoint = new THREE.Vector3(0, 4, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  for (const obj of data.objects) {
    if (obj.type !== "part" && obj.type !== "spawn") continue;

    const [cx, cy, cz] = obj.position;
    const [w, h, d] = obj.scale;
    const colorHex =
      typeof obj.props?.color === "string"
        ? obj.props.color
        : obj.type === "spawn"
          ? "#cbd5e1"
          : "#6b7280";
    const isBaseplate = obj.props?.isBaseplate === true || obj.props?.texture === "grid";

    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);

    let mat: THREE.Material | THREE.Material[];
    if (obj.type === "spawn") {
      const spawnTex = makeSpawnTexture();
      disposables.push(spawnTex);
      const topMat = new THREE.MeshStandardMaterial({
        map: spawnTex,
        roughness: 0.72,
        metalness: 0.05,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.78,
        metalness: 0.04,
      });
      disposables.push(topMat, sideMat);
      // BoxGeometry material order: [+X, -X, +Y (top), -Y (bottom), +Z, -Z]
      mat = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    } else {
      const studTex = getBaseStudTexture(colorHex).clone();
      studTex.needsUpdate = true;
      studTex.wrapS = THREE.RepeatWrapping;
      studTex.wrapT = THREE.RepeatWrapping;
      studTex.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
      disposables.push(studTex);
      const partMat = new THREE.MeshStandardMaterial({
        map: studTex,
        roughness: isBaseplate ? 0.88 : 0.76,
        metalness: 0.04,
      });
      disposables.push(partMat);
      mat = partMat;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
    mesh.castShadow = !isBaseplate;
    mesh.receiveShadow = true;
    scene.add(mesh);

    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });

    if (obj.type === "spawn") {
      spawnPoint.set(cx, cy + h / 2 + 3, cz);
    }
  }

  return {
    colliders,
    spawnPoint,
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
