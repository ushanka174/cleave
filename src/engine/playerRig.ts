// Canonical orientation: +Z forward, +X is character-left (leftArm/leftLeg), -X is character-right.
import * as THREE from "three";

export interface AvatarSkin {
  head: string;
  torso: string;
  leftArm: string;
  rightArm: string;
  leftLeg: string;
  rightLeg: string;
  face?: string;
  hat?: string;
  back?: string;
}

export interface BlockRig {
  root: THREE.Group;
  updateAnimation: (dt: number, speed: number, grounded: boolean) => void;
  dispose: () => void;
}

function makePart(w: number, h: number, d: number, color: string): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeFaceTexture(faceId = "smile"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = "#18181b";
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";

    // Eyes
    if (faceId === "cool") {
      ctx.fillRect(22, 42, 34, 18);
      ctx.fillRect(72, 42, 34, 18);
      ctx.fillRect(54, 46, 20, 6);
    } else if (faceId === "wink") {
      ctx.beginPath(); ctx.arc(42, 50, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(76, 52); ctx.lineTo(94, 52); ctx.stroke();
    } else if (faceId === "angry") {
      ctx.beginPath(); ctx.arc(42, 54, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(86, 54, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(30, 38); ctx.lineTo(52, 46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(98, 38); ctx.lineTo(76, 46); ctx.stroke();
    } else if (faceId === "sleepy") {
      ctx.beginPath(); ctx.moveTo(32, 52); ctx.lineTo(52, 52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(76, 52); ctx.lineTo(96, 52); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(42, 50, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(86, 50, 7, 0, Math.PI * 2); ctx.fill();
    }

    // Mouth
    ctx.beginPath();
    if (faceId === "surprised" || faceId === "hurt") {
      ctx.arc(64, 86, 10, 0, Math.PI * 2);
      ctx.stroke();
    } else if (faceId === "angry") {
      ctx.arc(64, 96, 18, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (faceId === "grin" || faceId === "happy") {
      ctx.arc(64, 74, 22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.fill();
    } else if (faceId === "smug") {
      ctx.moveTo(48, 86);
      ctx.quadraticCurveTo(70, 92, 86, 78);
      ctx.stroke();
    } else {
      ctx.arc(64, 74, 20, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBlockRig(skin: AvatarSkin): BlockRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Torso (center y = 3.0)
  const torso = makePart(2, 2, 1, skin.torso);
  torso.position.set(0, 3, 0);
  body.add(torso);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.55, 0);
  const head = makePart(1.2, 1.1, 1.1, skin.head);
  headGroup.add(head);

  const faceTex = makeFaceTexture(skin.face);
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.0),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true })
  );
  facePlane.position.set(0, 0, 0.56);
  headGroup.add(facePlane);

  // Minimalist hat accessory support matching Avatar page IDs
  if (skin.hat && skin.hat !== "none") {
    const hatColor =
      skin.hat === "crown" || skin.hat === "halo"
        ? "#fbbf24"
        : skin.hat === "wizard"
          ? "#4338ca"
          : skin.hat === "bandana"
            ? "#dc2626"
            : "#18181b";
    const hatMesh =
      skin.hat === "halo"
        ? new THREE.Mesh(
            new THREE.TorusGeometry(0.55, 0.08, 8, 24),
            new THREE.MeshStandardMaterial({ color: hatColor, emissive: "#f59e0b", emissiveIntensity: 0.4 })
          )
        : makePart(1.35, skin.hat === "tophat" || skin.hat === "wizard" ? 0.9 : 0.4, 1.35, hatColor);
    if (skin.hat === "halo") {
      hatMesh.rotation.x = Math.PI / 2;
      hatMesh.position.set(0, 0.85, 0);
    } else {
      hatMesh.position.set(0, 0.68, 0);
    }
    headGroup.add(hatMesh);
  }
  body.add(headGroup);

  // Back accessory placeholder silhouette matching Avatar page IDs
  if (skin.back && skin.back !== "none") {
    const backColor = skin.back === "cape" ? "#b91c1c" : skin.back === "wings" ? "#f8fafc" : "#334155";
    const backMesh = makePart(skin.back === "wings" || skin.back === "darkwings" ? 2.6 : 1.4, 1.9, 0.22, backColor);
    backMesh.position.set(0, 3.0, -0.62);
    body.add(backMesh);
  }

  // Pivoted limbs (unarmed symmetric swing)
  const makeLimbPivot = (x: number, y: number, w: number, h: number, d: number, color: string) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = makePart(w, h, d, color);
    mesh.position.set(0, -h / 2, 0);
    pivot.add(mesh);
    body.add(pivot);
    return pivot;
  };

  const leftArm = makeLimbPivot(1.5, 3.9, 1, 2, 1, skin.leftArm);
  const rightArm = makeLimbPivot(-1.5, 3.9, 1, 2, 1, skin.rightArm);
  const leftLeg = makeLimbPivot(0.5, 2.0, 1, 2, 1, skin.leftLeg);
  const rightLeg = makeLimbPivot(-0.5, 2.0, 1, 2, 1, skin.rightLeg);

  let phase = 0;
  let idleTime = 0;

  return {
    root,
    updateAnimation(dt, speed, grounded) {
      idleTime += dt;
      if (!grounded) {
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.5, 12 * dt);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.5, 12 * dt);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0.35, 12 * dt);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -0.25, 12 * dt);
        return;
      }

      if (speed > 0.6) {
        phase += dt * (4.8 + speed * 0.38);
        const amp = Math.min(1.1, speed / 18);
        const swing = Math.sin(phase) * amp;
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.9;
        rightArm.rotation.x = swing * 0.9;
        body.position.y = Math.abs(Math.cos(phase)) * 0.14 * amp;
      } else {
        const breath = Math.sin(idleTime * 2.4);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, 10 * dt);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, 10 * dt);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, breath * 0.04, 10 * dt);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -breath * 0.04, 10 * dt);
        body.position.y = THREE.MathUtils.lerp(body.position.y, breath * 0.03, 10 * dt);
      }
    },
    dispose() {
      faceTex.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
