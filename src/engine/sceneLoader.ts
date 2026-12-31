import * as THREE from "three";
import { APP_CONFIG } from "@/lib/constants";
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
  const loader = new THREE.TextureLoader();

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

    let mat: THREE.MeshStandardMaterial;
    if (isBaseplate) {
      const tex = loader.load(APP_CONFIG.defaultBaseplateTexture);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.repeat.set(Math.max(1, w / 16), Math.max(1, d / 16));
      disposables.push(tex);
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 });
    } else {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78, metalness: 0.05 });
    }
    disposables.push(mat);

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
