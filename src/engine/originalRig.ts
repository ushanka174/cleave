import * as THREE from "three";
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

interface AccessoryOption {
  id: string;
  label: string;
}

interface AccessoryRefs {
  ring?: THREE.Group;
  tails?: THREE.Group;
  pivot?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  flames?: THREE.Mesh[];
  bloomSprites?: THREE.Sprite[];
}

interface AccessoryInstance {
  group: THREE.Group;
  animType: "halo" | "bandana" | "cape" | "wings" | "jetpack" | null;
  refs: AccessoryRefs;
}

interface AccMeshOptions {
  roughness?: number;
  metalness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  doubleSided?: boolean;
  noShadow?: boolean;
}

type R6PartName =
  | "Torso_00"
  | "Head_01"
  | "Left Arm_02"
  | "Right Arm_03"
  | "Left Leg_04"
  | "Right Leg_05";

interface RigState {
  pos: THREE.Vector3;
  yaw: number;
  vel: THREE.Vector3;
  grounded: boolean;
  face: string;
  walkPhase: number;
  climbPhase: number;
  runBlend: number;
  landDip: number;
  squash: number;
  turnBank: number;
  animTime: number;
  walkSpeed: number;
  flySpeed: number;
  flyPitch?: number;
  sprinting: boolean;
  alive: boolean;
  frozen: boolean;
  flying: boolean;
  climbing: boolean;
  emote: "flip" | "wave" | "dance" | null;
  emoteTimer: number;
  blinkOffset: number;
  hitFlash: number;
}

interface RigInternal {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  faceMesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  hatGroup: THREE.Group;
  backGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  mats: Record<"head" | "torso" | "leftArm" | "rightArm" | "leftLeg" | "rightLeg", THREE.MeshStandardMaterial>;
  applyFaceTexture: (hex: number | string | undefined, face: string) => void;
  applyAccessories: (hatId: string, backId: string) => void;
  getHatAnim: () => AccessoryInstance | null;
  getBackAnim: () => AccessoryInstance | null;
  getFace: () => string;
  getHeadHex: () => number;
  dispose: () => void;
}

// ---------------- Module-scoped shared procedural assets ----------------
let assetsReady = false;
let sharedR6Parts: Record<R6PartName, THREE.BufferGeometry> | null = null;
let sharedFaceGeo: THREE.BufferGeometry | null = null;
let jetpackBloomTex: THREE.CanvasTexture | null = null;
const faceTexCache = new Map<string, THREE.CanvasTexture>();

export const FACE_EXPRESSIONS: readonly AccessoryOption[] = [
  { id: "smile", label: "Smile" },
  { id: "grin", label: "Grin" },
  { id: "cool", label: "Cool" },
  { id: "wink", label: "Wink" },
  { id: "smug", label: "Smug" },
  { id: "angry", label: "Angry" },
  { id: "surprised", label: "Whoa" },
  { id: "happy", label: "Happy" },
  { id: "sleepy", label: "Sleepy" },
  { id: "hurt", label: "Oof" },
];

export const HAT_ACCESSORIES: readonly AccessoryOption[] = [
  { id: "none", label: "None" },
  { id: "dominus", label: "Dominus" },
  { id: "crown", label: "Crown" },
  { id: "valkyrie", label: "Valkyrie" },
  { id: "tophat", label: "Top Hat" },
  { id: "cap", label: "Cap" },
  { id: "wizard", label: "Wizard" },
  { id: "halo", label: "Halo" },
  { id: "bandana", label: "Bandana" },
  { id: "horns", label: "Horns" },
];

export const BACK_ACCESSORIES: readonly AccessoryOption[] = [
  { id: "none", label: "None" },
  { id: "cape", label: "Cape" },
  { id: "wings", label: "Wings" },
  { id: "darkwings", label: "Dark Wing" },
  { id: "katana", label: "Katanas" },
  { id: "shield", label: "Shield" },
  { id: "jetpack", label: "Jetpack" },
];

const VALID_FACES = new Set<string>([
  ...FACE_EXPRESSIONS.map((f) => f.id),
  "blink",
  "ko",
  "frozen",
]);
const VALID_HATS = new Set<string>(HAT_ACCESSORIES.map((a) => a.id));
const VALID_BACKS = new Set<string>(BACK_ACCESSORIES.map((a) => a.id));

function parseColorHex(value: number | string | undefined, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    try {
      return new THREE.Color(value).getHex();
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function getJetpackBloomTexture(): THREE.CanvasTexture {
  if (jetpackBloomTex) return jetpackBloomTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0.0, "rgba(224, 247, 255, 1.0)");
    g.addColorStop(0.22, "rgba(56, 189, 248, 0.85)");
    g.addColorStop(0.55, "rgba(14, 165, 233, 0.28)");
    g.addColorStop(1.0, "rgba(2, 132, 199, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  jetpackBloomTex = new THREE.CanvasTexture(c);
  jetpackBloomTex.colorSpace = THREE.SRGBColorSpace;
  return jetpackBloomTex;
}

function ensureAssets(): void {
  if (assetsReady) return;
  initR6Assets();
  assetsReady = true;
}

function clearAccessoryGroup(group: THREE.Group): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  while (group.children.length > 0) {
    const ch = group.children.pop();
    if (!ch) continue;
    ch.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) geos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else if (obj.material) mats.add(obj.material);
      } else if (obj instanceof THREE.Sprite) {
        if (obj.material) mats.add(obj.material);
      }
    });
  }
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function accMesh(geo: THREE.BufferGeometry, color: number, opts: AccMeshOptions = {}): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.42,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.12,
    emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
    emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
    side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = !opts.noShadow;
  m.receiveShadow = false;
  return m;
}

function makeLathe(
  pts: readonly (readonly [number, number])[],
  segs = 48,
  phiStart = 0,
  phiLen = Math.PI * 2
): THREE.LatheGeometry {
  const v2 = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(v2, segs, phiStart, phiLen);
  g.computeVertexNormals();
  return g;
}

function makeBevelExtrude(
  shape: THREE.Shape,
  depth: number,
  bevel = 0.025,
  curveSegs = 28
): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 4,
    curveSegments: curveSegs,
  });
  g.computeVertexNormals();
  return g;
}

function makeTaperedTubeGeo(
  curve: THREE.Curve<THREE.Vector3>,
  segs: number,
  radialSegs: number,
  radiusFn: (u: number) => number,
  capEnds = true
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, pt);
    const rad = Math.max(0.002, radiusFn(u));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      v.set(
        pt.x + rad * (cosA * N.x + sinA * B.x),
        pt.y + rad * (cosA * N.y + sinA * B.y),
        pt.z + rad * (cosA * N.z + sinA * B.z)
      );
      pos.push(v.x, v.y, v.z);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = b + 1;
      const d = a + 1;
      idx.push(a, d, b, b, d, c);
    }
  }

  if (capEnds) {
    const startC = pos.length / 3;
    curve.getPointAt(0, pt);
    pos.push(pt.x, pt.y, pt.z);
    for (let j = 0; j < radialSegs; j++) idx.push(startC, j + 1, j);
    const endC = pos.length / 3;
    curve.getPointAt(1, pt);
    pos.push(pt.x, pt.y, pt.z);
    const lastRow = segs * stride;
    for (let j = 0; j < radialSegs; j++) idx.push(endC, lastRow + j, lastRow + j + 1);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bendGeoZ<T extends THREE.BufferGeometry>(geo: T, radius: number, zDir = 1): T {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = x / radius;
    const r = radius + z * zDir;
    p.setXYZ(i, Math.sin(ang) * r, y, (Math.cos(ang) - 1) * r * zDir + z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function makeDrapedClothGeo(
  wTop: number,
  wBot: number,
  h: number,
  segX: number,
  segY: number,
  folds: number,
  foldAmp: number,
  curveBack = 0.22
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= segY; r++) {
    const v = r / segY;
    const y = -v * h;
    const w = wTop + (wBot - wTop) * Math.pow(v, 0.85);
    const arch = -Math.sin(v * Math.PI * 0.65) * curveBack;
    for (let c = 0; c <= segX; c++) {
      const u = c / segX - 0.5;
      const x = u * w;
      const fold = Math.sin(u * Math.PI * 2 * folds) * foldAmp * (0.18 + v * 0.82);
      const edgeCurl = -Math.abs(u) * 0.14 * (0.4 + v * 0.6);
      pos.push(x, y, arch + fold + edgeCurl);
    }
  }
  const stride = segX + 1;
  for (let r = 0; r < segY; r++) {
    for (let c = 0; c < segX; c++) {
      const a = r * stride + c;
      const b = (r + 1) * stride + c;
      const cc = b + 1;
      const d = a + 1;
      idx.push(a, d, b, b, d, cc);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeFeatherGeo(
  len: number,
  width: number,
  thickness = 0.045,
  curveUp = 0.18
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(
    len * 0.28,
    width * 0.65,
    len * 0.72,
    width * 0.58 + curveUp,
    len,
    curveUp * 0.45
  );
  s.bezierCurveTo(
    len * 0.78,
    -width * 0.22 + curveUp * 0.35,
    len * 0.32,
    -width * 0.48,
    0,
    -width * 0.12
  );
  s.closePath();
  const g = makeBevelExtrude(s, thickness, thickness * 0.48, 20);
  g.translate(0, 0, -thickness * 0.5);
  return g;
}

function makeFiveStarGeo(outerR: number, innerR: number, depth = 0.03): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    if (i === 0) s.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
    else s.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  s.closePath();
  return makeBevelExtrude(s, depth, depth * 0.45, 8);
}

// ---------------- Hats ----------------
function buildHatAccessory(id: string): AccessoryInstance | null {
  if (!id || id === "none" || !VALID_HATS.has(id)) return null;
  const group = new THREE.Group();
  const refs: AccessoryRefs = {};
  let animType: AccessoryInstance["animType"] = null;

  switch (id) {
    case "dominus": {
      const hoodCol = 0x1b212d;
      const trimCol = 0xf5cd30;

      const cowlPts: [number, number][] = [
        [0.72, 0.02],
        [0.76, 0.3],
        [0.75, 0.62],
        [0.71, 0.9],
        [0.62, 1.12],
        [0.44, 1.25],
        [0.2, 1.32],
        [0.0, 1.34],
      ];
      const cowl = accMesh(makeLathe(cowlPts, 48, Math.PI * 0.28, Math.PI * 1.44), hoodCol, {
        roughness: 0.46,
        metalness: 0.26,
        doubleSided: true,
      });
      cowl.position.set(0, 0.0, -0.05);
      cowl.scale.set(1.04, 1.0, 1.12);
      group.add(cowl);

      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.68, 0.14, 0.38),
        new THREE.Vector3(-0.74, 0.6, 0.44),
        new THREE.Vector3(-0.56, 1.0, 0.56),
        new THREE.Vector3(0, 1.18, 0.72),
        new THREE.Vector3(0.56, 1.0, 0.56),
        new THREE.Vector3(0.74, 0.6, 0.44),
        new THREE.Vector3(0.68, 0.14, 0.38),
      ]);
      const trimGeo = makeTaperedTubeGeo(archCurve, 44, 16, (u) => 0.058 + Math.sin(u * Math.PI) * 0.024);
      group.add(accMesh(trimGeo, trimCol, { roughness: 0.24, metalness: 0.85 }));

      const rimGeo = makeTaperedTubeGeo(archCurve, 36, 14, () => 0.088);
      const rim = accMesh(rimGeo, hoodCol, { roughness: 0.5, metalness: 0.22 });
      rim.position.set(0, 0.02, -0.07);
      group.add(rim);

      const crestCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.18, 0.7),
        new THREE.Vector3(0, 1.38, 0.26),
        new THREE.Vector3(0, 1.36, -0.24),
        new THREE.Vector3(0, 1.06, -0.76),
      ]);
      group.add(
        accMesh(
          makeTaperedTubeGeo(crestCurve, 28, 14, (u) => 0.052 * (1 - u * 0.35)),
          trimCol,
          { roughness: 0.24, metalness: 0.85 }
        )
      );

      ([-1, 1] as const).forEach((side) => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.68, 0.66, -0.1);
        for (let f = 0; f < 3; f++) {
          const fg = makeFeatherGeo(0.72 - f * 0.12, 0.22 - f * 0.02, 0.048, 0.16);
          const fm = accMesh(fg, f === 1 ? trimCol : hoodCol, {
            roughness: f === 1 ? 0.24 : 0.42,
            metalness: f === 1 ? 0.85 : 0.32,
          });
          fm.rotation.set(
            0.18 + f * 0.12,
            -side * (Math.PI * 0.52 + 0.18),
            side * (0.68 - f * 0.36)
          );
          fm.position.set(side * 0.04, 0.16 - f * 0.12, -f * 0.04);
          wg.add(fm);
        }
        group.add(wg);
      });

      const bezel = accMesh(
        makeLathe(
          [
            [0, 0],
            [0.15, 0],
            [0.17, 0.06],
            [0.12, 0.09],
            [0, 0.09],
          ],
          32
        ),
        trimCol,
        { roughness: 0.22, metalness: 0.88 }
      );
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 1.18, 0.68);
      const gem = accMesh(new THREE.OctahedronGeometry(0.125, 1), 0xef4444, {
        roughness: 0.12,
        metalness: 0.35,
        emissive: 0x991b1b,
        emissiveIntensity: 0.62,
      });
      gem.scale.set(0.88, 1.22, 0.68);
      gem.position.set(0, 1.18, 0.77);
      group.add(bezel, gem);
      break;
    }
    case "crown": {
      const gold = 0xf5cd30;
      const bandPts: [number, number][] = [
        [0.54, 0.87],
        [0.58, 0.89],
        [0.59, 0.94],
        [0.57, 1.0],
        [0.6, 1.06],
        [0.64, 1.12],
        [0.61, 1.15],
        [0.56, 1.14],
        [0.54, 1.04],
        [0.52, 0.9],
        [0.54, 0.87],
      ];
      group.add(accMesh(makeLathe(bandPts, 64), gold, { roughness: 0.22, metalness: 0.88 }));
      const velvet = accMesh(
        makeLathe(
          [
            [0, 1.02],
            [0.38, 1.22],
            [0.53, 1.1],
            [0.51, 0.94],
            [0, 0.94],
          ],
          40
        ),
        0x991b1b,
        { roughness: 0.82, metalness: 0.04 }
      );
      group.add(velvet);

      const tineShape = new THREE.Shape();
      tineShape.moveTo(-0.19, 0);
      tineShape.bezierCurveTo(-0.16, 0.18, -0.06, 0.34, 0, 0.44);
      tineShape.bezierCurveTo(0.06, 0.34, 0.16, 0.18, 0.19, 0);
      tineShape.closePath();
      const tineGeo = makeBevelExtrude(tineShape, 0.065, 0.022, 24);
      tineGeo.translate(0, 0, -0.0325);

      const gemColors = [0xef4444, 0x2563eb, 0x10b981, 0xef4444, 0x2563eb, 0x10b981];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const holder = new THREE.Group();
        holder.rotation.y = a;
        const tine = accMesh(tineGeo, gold, { roughness: 0.22, metalness: 0.88 });
        tine.position.set(0, 1.11, 0.61);
        tine.rotation.x = 0.14;
        const orb = accMesh(new THREE.SphereGeometry(0.072, 20, 16), gold, {
          roughness: 0.18,
          metalness: 0.9,
        });
        orb.position.set(0, 1.56, 0.67);
        const bezel = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.095, 0],
              [0.105, 0.035],
              [0.075, 0.055],
              [0, 0.055],
            ],
            24
          ),
          gold,
          { roughness: 0.2, metalness: 0.9 }
        );
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(0, 1.0, 0.56);
        const gem = accMesh(new THREE.OctahedronGeometry(0.072, 1), gemColors[i], {
          roughness: 0.1,
          metalness: 0.3,
          emissive: gemColors[i],
          emissiveIntensity: 0.38,
        });
        gem.position.set(0, 1.0, 0.61);
        holder.add(tine, orb, bezel, gem);
        group.add(holder);
      }
      break;
    }
    case "valkyrie": {
      const silver = 0xe2e8f0;
      const gold = 0xf5cd30;
      const bandPts: [number, number][] = [
        [0.61, 0.82],
        [0.64, 0.85],
        [0.64, 0.96],
        [0.65, 1.04],
        [0.61, 1.08],
        [0.58, 1.04],
        [0.58, 0.84],
        [0.61, 0.82],
      ];
      group.add(accMesh(makeLathe(bandPts, 56), silver, { roughness: 0.22, metalness: 0.84 }));
      const trimRing = accMesh(new THREE.TorusGeometry(0.64, 0.03, 16, 56), gold, {
        roughness: 0.22,
        metalness: 0.88,
      });
      trimRing.rotation.x = Math.PI / 2;
      trimRing.position.set(0, 0.94, 0);
      group.add(trimRing);

      const dome = accMesh(
        new THREE.SphereGeometry(0.61, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42),
        silver,
        { roughness: 0.26, metalness: 0.78 }
      );
      dome.position.set(0, 0.78, 0);
      group.add(dome);

      const crestShape = new THREE.Shape();
      crestShape.moveTo(0, -0.14);
      crestShape.lineTo(0.22, 0.14);
      crestShape.lineTo(0.08, 0.24);
      crestShape.lineTo(0, 0.08);
      crestShape.lineTo(-0.08, 0.24);
      crestShape.lineTo(-0.22, 0.14);
      crestShape.closePath();
      const crest = accMesh(makeBevelExtrude(crestShape, 0.06, 0.02, 16), gold, {
        roughness: 0.2,
        metalness: 0.9,
      });
      crest.position.set(0, 0.96, 0.6);
      group.add(crest);

      ([-1, 1] as const).forEach((side) => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.62, 0.94, -0.02);
        const scroll = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.13, 0],
              [0.16, 0.06],
              [0.1, 0.12],
              [0, 0.12],
            ],
            24
          ),
          gold,
          { roughness: 0.22, metalness: 0.88 }
        );
        scroll.rotation.z = (-side * Math.PI) / 2;
        wg.add(scroll);
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const fg = makeFeatherGeo(0.86 - t * 0.34, 0.18 - t * 0.03, 0.038, 0.14);
          const fm = accMesh(fg, i % 2 === 0 ? silver : 0xf8fafc, {
            roughness: 0.26,
            metalness: i % 2 === 0 ? 0.65 : 0.25,
          });
          fm.position.set(side * 0.05, 0.04 - t * 0.08, -0.02 - t * 0.06);
          fm.rotation.set(
            0.22 + t * 0.12,
            -side * (Math.PI * 0.48 + 0.16 + t * 0.08),
            side * (0.76 - t * 0.92)
          );
          wg.add(fm);
        }
        group.add(wg);
      });
      break;
    }
    case "tophat": {
      const blk = 0x16181f;
      const brimPts: [number, number][] = [
        [0.5, 0.9],
        [0.66, 0.9],
        [0.8, 0.93],
        [0.88, 0.99],
        [0.86, 1.03],
        [0.79, 0.99],
        [0.66, 0.95],
        [0.51, 0.95],
      ];
      const crownPts: [number, number][] = [
        [0.5, 0.94],
        [0.51, 1.08],
        [0.5, 1.24],
        [0.53, 1.46],
        [0.58, 1.66],
        [0.59, 1.76],
        [0.54, 1.8],
        [0.32, 1.81],
        [0.0, 1.81],
      ];
      const ribbonPts: [number, number][] = [
        [0.515, 0.96],
        [0.525, 1.01],
        [0.52, 1.08],
        [0.53, 1.13],
        [0.515, 1.15],
      ];
      group.add(
        accMesh(makeLathe(brimPts, 64), blk, { roughness: 0.46, metalness: 0.16, doubleSided: true }),
        accMesh(makeLathe(crownPts, 64), blk, { roughness: 0.44, metalness: 0.16 }),
        accMesh(makeLathe(ribbonPts, 64), 0xb91c1c, { roughness: 0.35, metalness: 0.22 })
      );
      const bShape = new THREE.Shape();
      bShape.moveTo(-0.12, -0.09);
      bShape.lineTo(0.12, -0.09);
      bShape.lineTo(0.12, 0.09);
      bShape.lineTo(-0.12, 0.09);
      bShape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-0.07, -0.05);
      hole.lineTo(0.07, -0.05);
      hole.lineTo(0.07, 0.05);
      hole.lineTo(-0.07, 0.05);
      hole.closePath();
      bShape.holes.push(hole);
      const buckle = accMesh(makeBevelExtrude(bShape, 0.036, 0.015, 16), 0xf5cd30, {
        roughness: 0.22,
        metalness: 0.88,
      });
      buckle.position.set(0, 1.06, 0.52);
      group.add(buckle);
      break;
    }
    case "cap": {
      const red = 0xdc2626;
      const darkRed = 0xb91c1c;
      const wht = 0xf8fafc;
      const dome = accMesh(
        new THREE.SphereGeometry(0.64, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.54),
        red,
        { roughness: 0.62, metalness: 0.05, doubleSided: true }
      );
      dome.position.set(0, 0.82, 0);
      dome.scale.set(1.0, 0.96, 1.04);
      group.add(dome);

      const vShape = new THREE.Shape();
      vShape.moveTo(-0.56, 0);
      vShape.bezierCurveTo(-0.48, 0.62, -0.22, 0.82, 0, 0.84);
      vShape.bezierCurveTo(0.22, 0.82, 0.48, 0.62, 0.56, 0);
      vShape.bezierCurveTo(0.32, 0.14, -0.32, 0.14, -0.56, 0);
      const visorGeo = makeBevelExtrude(vShape, 0.05, 0.022, 28);
      visorGeo.rotateX(Math.PI / 2);
      const vp = visorGeo.attributes.position;
      for (let i = 0; i < vp.count; i++) {
        const x = vp.getX(i);
        const y = vp.getY(i);
        const z = vp.getZ(i);
        vp.setY(i, y - x * x * 0.36 - z * 0.08);
      }
      vp.needsUpdate = true;
      visorGeo.computeVertexNormals();
      const visor = accMesh(visorGeo, darkRed, { roughness: 0.6, metalness: 0.06 });
      visor.position.set(0, 0.86, 0.3);
      group.add(visor);

      const button = accMesh(new THREE.SphereGeometry(0.085, 24, 16), wht, { roughness: 0.45 });
      button.scale.set(1, 0.72, 1);
      button.position.set(0, 1.44, 0);
      const pShape = new THREE.Shape();
      pShape.absellipse(0, 0, 0.18, 0.12, 0, Math.PI * 2, false, 0);
      const patch = accMesh(makeBevelExtrude(pShape, 0.032, 0.012, 24), wht, { roughness: 0.68 });
      patch.position.set(0, 1.06, 0.59);
      patch.rotation.x = -0.38;
      group.add(button, patch);
      break;
    }
    case "wizard": {
      const indigo = 0x312e81;
      const gold = 0xf5cd30;
      const brimGeo = makeLathe(
        [
          [0.48, 0.9],
          [0.7, 0.9],
          [0.92, 0.94],
          [1.06, 0.99],
          [1.08, 1.02],
          [0.96, 0.98],
          [0.72, 0.94],
          [0.5, 0.95],
        ],
        64
      );
      const bp = brimGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i);
        const y = bp.getY(i);
        const z = bp.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.62) {
          const ang = Math.atan2(z, x);
          bp.setY(i, y + Math.sin(ang * 3 + 0.5) * 0.055 * (r - 0.62));
        }
      }
      bp.needsUpdate = true;
      brimGeo.computeVertexNormals();
      group.add(accMesh(brimGeo, indigo, { roughness: 0.66, metalness: 0.08, doubleSided: true }));

      const spireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.92, 0),
        new THREE.Vector3(0.02, 1.28, -0.06),
        new THREE.Vector3(0.08, 1.62, -0.22),
        new THREE.Vector3(0.14, 1.88, -0.44),
        new THREE.Vector3(0.18, 2.02, -0.68),
      ]);
      const spireGeo = makeTaperedTubeGeo(spireCurve, 40, 32, (u) => 0.57 * Math.pow(1 - u, 1.05));
      group.add(accMesh(spireGeo, indigo, { roughness: 0.66, metalness: 0.08 }));

      const band = accMesh(new THREE.TorusGeometry(0.56, 0.058, 20, 56), gold, {
        roughness: 0.28,
        metalness: 0.82,
      });
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 1.02, -0.01);
      group.add(band);

      const starGeo = makeFiveStarGeo(0.105, 0.044, 0.026);
      const stars: readonly (readonly [number, number, number, number, number])[] = [
        [0.03, 1.32, 0.27, -0.18, 0],
        [0.26, 1.48, 0.08, -0.2, 0.85],
        [-0.14, 1.62, -0.09, -0.25, -0.75],
      ];
      stars.forEach(([x, y, z, rx, ry]) => {
        const st = accMesh(starGeo, gold, {
          roughness: 0.2,
          metalness: 0.72,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
        });
        st.position.set(x, y, z);
        st.rotation.set(rx, ry, 0.2);
        group.add(st);
      });
      break;
    }
    case "halo": {
      const ring = new THREE.Group();
      ring.position.set(0, 1.44, 0);
      const outer = accMesh(new THREE.TorusGeometry(0.52, 0.068, 28, 72), 0xfde047, {
        roughness: 0.16,
        metalness: 0.82,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        noShadow: true,
      });
      outer.rotation.x = Math.PI / 2;
      const inner = accMesh(new THREE.TorusGeometry(0.42, 0.022, 16, 64), 0xfef9c3, {
        roughness: 0.12,
        metalness: 0.65,
        emissive: 0xfde047,
        emissiveIntensity: 1.15,
        noShadow: true,
      });
      inner.rotation.x = Math.PI / 2;
      ring.add(outer, inner);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const mote = accMesh(new THREE.OctahedronGeometry(0.052, 1), 0xfef08a, {
          roughness: 0.1,
          metalness: 0.4,
          emissive: 0xfacc15,
          emissiveIntensity: 1.1,
          noShadow: true,
        });
        mote.position.set(Math.sin(a) * 0.66, 0, Math.cos(a) * 0.66);
        ring.add(mote);
      }
      group.add(ring);
      refs.ring = ring;
      animType = "halo";
      break;
    }
    case "bandana": {
      const red = 0xdc2626;
      const darkRed = 0xb91c1c;
      const bandPts: [number, number][] = [
        [0.612, 0.77],
        [0.63, 0.8],
        [0.625, 0.84],
        [0.636, 0.89],
        [0.624, 0.93],
        [0.632, 0.96],
        [0.608, 0.98],
      ];
      group.add(accMesh(makeLathe(bandPts, 64), red, { roughness: 0.72, metalness: 0.04, doubleSided: true }));
      const knot = accMesh(new THREE.SphereGeometry(0.145, 24, 18), darkRed, {
        roughness: 0.72,
        metalness: 0.04,
      });
      knot.scale.set(1.18, 0.92, 0.95);
      knot.position.set(0, 0.88, -0.64);
      group.add(knot);
      const tails = new THREE.Group();
      tails.position.set(0, 0.86, -0.68);
      const t1 = accMesh(makeDrapedClothGeo(0.15, 0.22, 0.82, 8, 16, 1.5, 0.025, 0.14), red, {
        roughness: 0.72,
        doubleSided: true,
      });
      t1.position.set(-0.1, -0.02, -0.04);
      t1.rotation.set(0.28, -0.14, -0.22);
      const t2 = accMesh(makeDrapedClothGeo(0.14, 0.2, 0.68, 8, 14, 1.5, 0.022, 0.12), darkRed, {
        roughness: 0.72,
        doubleSided: true,
      });
      t2.position.set(0.1, -0.02, -0.04);
      t2.rotation.set(0.22, 0.14, 0.26);
      tails.add(t1, t2);
      group.add(tails);
      refs.tails = tails;
      animType = "bandana";
      break;
    }
    case "horns": {
      ([-1, 1] as const).forEach((side) => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.36, 0.94, 0.04),
          new THREE.Vector3(side * 0.54, 1.12, 0.12),
          new THREE.Vector3(side * 0.72, 1.32, 0.14),
          new THREE.Vector3(side * 0.76, 1.56, 0.04),
          new THREE.Vector3(side * 0.66, 1.76, 0.18),
        ]);
        const hornGeo = makeTaperedTubeGeo(curve, 36, 24, (u) => {
          const base = 0.165 * Math.pow(1 - u, 0.92);
          const ridge = 1 + Math.sin(u * Math.PI * 16) * 0.07 * (1 - u);
          return base * ridge;
        });
        const mat = new THREE.MeshStandardMaterial({
          color: 0x2a141c,
          roughness: 0.3,
          metalness: 0.38,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.35,
        });
        const hornMesh = new THREE.Mesh(hornGeo, mat);
        hornMesh.castShadow = true;
        hornMesh.receiveShadow = false;
        const collar = accMesh(new THREE.TorusGeometry(0.16, 0.032, 16, 32), 0xf5cd30, {
          roughness: 0.24,
          metalness: 0.85,
        });
        collar.position.set(side * 0.38, 0.96, 0.05);
        collar.rotation.set(Math.PI / 2 - 0.32, 0, -side * 0.68);
        group.add(hornMesh, collar);
      });
      break;
    }
  }
  return { group, animType, refs };
}

// ---------------- Back Accessories ----------------
function buildBackAccessory(id: string): AccessoryInstance | null {
  if (!id || id === "none" || !VALID_BACKS.has(id)) return null;
  const group = new THREE.Group();
  const refs: AccessoryRefs = {};
  let animType: AccessoryInstance["animType"] = null;

  switch (id) {
    case "cape": {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.96, -0.52);
      const clothGeo = makeDrapedClothGeo(1.72, 2.38, 2.34, 28, 24, 3.0, 0.075, 0.24);
      const cloth = accMesh(clothGeo, 0xb91c1c, {
        roughness: 0.78,
        metalness: 0.05,
        doubleSided: true,
      });
      group.add(pivot);
      pivot.add(cloth);

      const hemCurvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const u = i / 20 - 0.5;
        const fold = Math.sin(u * Math.PI * 2 * 3.0) * 0.075;
        const edgeCurl = -Math.abs(u) * 0.14;
        hemCurvePts.push(
          new THREE.Vector3(u * 2.38, -2.32, -Math.sin(Math.PI * 0.65) * 0.24 + fold + edgeCurl)
        );
      }
      pivot.add(
        accMesh(
          makeTaperedTubeGeo(new THREE.CatmullRomCurve3(hemCurvePts), 36, 12, () => 0.055),
          0xf5cd30,
          { roughness: 0.26, metalness: 0.84 }
        )
      );

      [-0.8, 0.8].forEach((cx) => {
        const med = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.16, 0],
              [0.18, 0.05],
              [0.11, 0.1],
              [0, 0.11],
            ],
            28
          ),
          0xf5cd30,
          { roughness: 0.22, metalness: 0.88 }
        );
        med.rotation.x = Math.PI / 2;
        med.position.set(cx, 0.02, -0.02);
        pivot.add(med);
      });

      const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.78, 0.02, 0.02),
        new THREE.Vector3(-0.38, -0.14, 0.08),
        new THREE.Vector3(0, -0.2, 0.09),
        new THREE.Vector3(0.38, -0.14, 0.08),
        new THREE.Vector3(0.78, 0.02, 0.02),
      ]);
      pivot.add(
        accMesh(makeTaperedTubeGeo(chainCurve, 28, 12, () => 0.032), 0xf5cd30, {
          roughness: 0.24,
          metalness: 0.86,
        })
      );
      refs.pivot = pivot;
      animType = "cape";
      break;
    }
    case "wings": {
      const makeWing = (side: -1 | 1): THREE.Group => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.24, 0.44, -0.56);
        const armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.48, 0.62, -0.12),
          new THREE.Vector3(side * 1.18, 1.02, -0.22),
          new THREE.Vector3(side * 1.76, 0.78, -0.32),
        ]);
        wg.add(
          accMesh(
            makeTaperedTubeGeo(armCurve, 32, 16, (u) => 0.11 * (1 - u * 0.55)),
            0xf5cd30,
            { roughness: 0.24, metalness: 0.84 }
          )
        );
        for (let i = 0; i < 7; i++) {
          const t = i / 6;
          const fg = makeFeatherGeo(1.62 - t * 0.52, 0.3 - t * 0.04, 0.042, 0.22);
          const fm = accMesh(fg, i % 2 === 0 ? 0xf8fafc : 0xe2e8f0, {
            roughness: 0.56,
            metalness: 0.08,
          });
          const origin = new THREE.Vector3();
          armCurve.getPointAt(0.22 + t * 0.72, origin);
          fm.position.copy(origin);
          if (side < 0) fm.scale.x = -1;
          fm.rotation.set(0.08, side * 0.08, side * (-0.32 - t * 0.78));
          wg.add(fm);
        }
        for (let i = 0; i < 4; i++) {
          const t = i / 3;
          const fg = makeFeatherGeo(0.95 - t * 0.2, 0.26, 0.045, 0.14);
          const fm = accMesh(fg, 0xffffff, { roughness: 0.5, metalness: 0.06 });
          const origin = new THREE.Vector3();
          armCurve.getPointAt(0.18 + t * 0.52, origin);
          fm.position.set(origin.x, origin.y - 0.14, origin.z + 0.05);
          if (side < 0) fm.scale.x = -1;
          fm.rotation.set(0.12, side * 0.1, side * (-0.42 - t * 0.65));
          wg.add(fm);
        }
        return wg;
      };
      const lW = makeWing(1);
      const rW = makeWing(-1);
      group.add(lW, rW);
      refs.leftWing = lW;
      refs.rightWing = rW;
      animType = "wings";
      break;
    }
    case "darkwings": {
      const boneCol = 0x161922;
      const webCol = 0x2b0b12;
      const accent = 0xdc2626;
      const makeDarkWing = (side: -1 | 1): THREE.Group => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.22, 0.42, -0.56);
        const armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.58, 0.66, -0.14),
          new THREE.Vector3(side * 1.38, 1.08, -0.26),
          new THREE.Vector3(side * 1.96, 0.72, -0.34),
        ]);
        wg.add(
          accMesh(
            makeTaperedTubeGeo(armCurve, 32, 16, (u) => 0.115 * (1 - u * 0.68)),
            boneCol,
            { roughness: 0.34, metalness: 0.42 }
          )
        );
        const clawCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 1.36, 1.06, -0.26),
          new THREE.Vector3(side * 1.44, 1.36, -0.12),
          new THREE.Vector3(side * 1.36, 1.54, 0.04),
        ]);
        wg.add(
          accMesh(
            makeTaperedTubeGeo(clawCurve, 16, 12, (u) => 0.075 * (1 - u * 0.92)),
            accent,
            { roughness: 0.25, metalness: 0.4, emissive: 0x7f1d1d, emissiveIntensity: 0.4 }
          )
        );
        const ribTips = [
          new THREE.Vector3(side * 1.88, -0.12, -0.3),
          new THREE.Vector3(side * 1.36, -0.54, -0.24),
          new THREE.Vector3(side * 0.76, -0.78, -0.18),
        ];
        ribTips.forEach((tip, ri) => {
          const mid = new THREE.Vector3(side * (1.28 - ri * 0.22), 0.34 - ri * 0.16, -0.22);
          const root = new THREE.Vector3(side * 1.28, 0.98, -0.24);
          wg.add(
            accMesh(
              makeTaperedTubeGeo(
                new THREE.CatmullRomCurve3([root, mid, tip]),
                22,
                12,
                (u) => 0.055 * (1 - u * 0.65)
              ),
              boneCol,
              { roughness: 0.34, metalness: 0.45 }
            )
          );
        });
        const mShape = new THREE.Shape();
        mShape.moveTo(0, 0);
        mShape.bezierCurveTo(side * 0.56, 0.64, side * 1.22, 1.02, side * 1.94, 0.72);
        mShape.quadraticCurveTo(side * 1.72, 0.28, side * 1.88, -0.12);
        mShape.quadraticCurveTo(side * 1.54, -0.02, side * 1.36, -0.54);
        mShape.quadraticCurveTo(side * 1.04, -0.34, side * 0.76, -0.78);
        mShape.quadraticCurveTo(side * 0.42, -0.24, 0, -0.18);
        mShape.closePath();
        const memGeo = makeBevelExtrude(mShape, 0.025, 0.008, 24);
        memGeo.translate(0, 0, -0.22);
        wg.add(
          accMesh(memGeo, webCol, {
            roughness: 0.48,
            metalness: 0.18,
            emissive: 0x450a0a,
            emissiveIntensity: 0.45,
            doubleSided: true,
          })
        );
        return wg;
      };
      const lW = makeDarkWing(1);
      const rW = makeDarkWing(-1);
      group.add(lW, rW);
      refs.leftWing = lW;
      refs.rightWing = rW;
      animType = "wings";
      break;
    }
    case "katana": {
      ([-1, 1] as const).forEach((side) => {
        const k = new THREE.Group();
        k.position.set(0, 0.08, -0.58 - (side === 1 ? 0.06 : 0));
        k.rotation.z = side * 0.7;
        const bladeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.08, -1.24, 0),
          new THREE.Vector3(0.01, -0.15, 0),
          new THREE.Vector3(0.02, 1.08, 0),
        ]);
        const sheath = accMesh(makeTaperedTubeGeo(bladeCurve, 32, 16, () => 0.085), 0x111827, {
          roughness: 0.24,
          metalness: 0.55,
        });
        sheath.scale.set(0.75, 1, 1.3);
        const kojiri = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.09, 0],
              [0.095, 0.14],
              [0.06, 0.18],
              [0, 0.18],
            ],
            24
          ),
          0xf5cd30,
          { roughness: 0.22, metalness: 0.88 }
        );
        kojiri.position.set(-0.06, -1.32, 0);
        kojiri.scale.set(0.78, 1, 1.25);
        const tsuba = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.24, 0],
              [0.26, 0.03],
              [0.24, 0.06],
              [0, 0.06],
            ],
            32
          ),
          0xf5cd30,
          { roughness: 0.22, metalness: 0.88 }
        );
        tsuba.position.set(0.02, 1.08, 0);
        const hiltPts: [number, number][] = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          hiltPts.push([0.068 + (i % 2 === 0 ? 0.01 : -0.004), 1.14 + t * 0.76]);
        }
        const hilt = accMesh(makeLathe(hiltPts, 24), side === 1 ? 0xdc2626 : 0x2563eb, {
          roughness: 0.62,
          metalness: 0.12,
        });
        hilt.position.set(0.02, 0, 0);
        hilt.scale.set(0.8, 1, 1.22);
        const pommel = accMesh(
          makeLathe(
            [
              [0, 0],
              [0.085, 0],
              [0.09, 0.09],
              [0.04, 0.12],
              [0, 0.12],
            ],
            24
          ),
          0xf5cd30,
          { roughness: 0.22, metalness: 0.88 }
        );
        pommel.position.set(0.02, 1.9, 0);
        pommel.scale.set(0.82, 1, 1.22);
        k.add(sheath, kojiri, tsuba, hilt, pommel);
        group.add(k);
      });
      break;
    }
    case "shield": {
      const mkHeater = (sc: number): THREE.Shape => {
        const s = new THREE.Shape();
        s.moveTo(-0.7 * sc, 0.78 * sc);
        s.lineTo(0.7 * sc, 0.78 * sc);
        s.bezierCurveTo(0.76 * sc, 0.05 * sc, 0.56 * sc, -0.58 * sc, 0, -0.92 * sc);
        s.bezierCurveTo(-0.56 * sc, -0.58 * sc, -0.76 * sc, 0.05 * sc, -0.7 * sc, 0.78 * sc);
        s.closePath();
        return s;
      };
      const outerShape = mkHeater(1.0);
      const innerShape = mkHeater(0.84);
      outerShape.holes.push(innerShape);
      const frameGeo = bendGeoZ(makeBevelExtrude(outerShape, 0.11, 0.03, 32), 3.4, -1);
      const plateGeo = bendGeoZ(makeBevelExtrude(innerShape, 0.09, 0.015, 32), 3.4, -1);
      const plate = accMesh(plateGeo, 0x475569, { roughness: 0.34, metalness: 0.72 });
      plate.position.set(0, 0.12, -0.71);
      const frame = accMesh(frameGeo, 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
      frame.position.set(0, 0.12, -0.72);
      const cShape = new THREE.Shape();
      cShape.moveTo(-0.1, 0.16);
      cShape.lineTo(-0.14, 0.62);
      cShape.lineTo(0.14, 0.62);
      cShape.lineTo(0.1, 0.16);
      cShape.lineTo(0.46, 0.2);
      cShape.lineTo(0.46, -0.04);
      cShape.lineTo(0.1, 0.0);
      cShape.lineTo(0.14, -0.6);
      cShape.lineTo(-0.14, -0.6);
      cShape.lineTo(-0.1, 0.0);
      cShape.lineTo(-0.46, -0.04);
      cShape.lineTo(-0.46, 0.2);
      cShape.closePath();
      const crossGeo = bendGeoZ(makeBevelExtrude(cShape, 0.045, 0.016, 16), 3.4, -1);
      const cross = accMesh(crossGeo, 0xdc2626, { roughness: 0.38, metalness: 0.18 });
      cross.position.set(0, 0.12, -0.75);
      const boss = accMesh(new THREE.SphereGeometry(0.15, 28, 20), 0xf5cd30, {
        roughness: 0.18,
        metalness: 0.9,
      });
      boss.scale.set(1, 1, 0.55);
      boss.position.set(0, 0.2, -0.77);
      group.add(plate, frame, cross, boss);
      break;
    }
    case "jetpack": {
      const chassisShape = new THREE.Shape();
      chassisShape.moveTo(-0.56, 0.56);
      chassisShape.lineTo(0.56, 0.56);
      chassisShape.bezierCurveTo(0.68, 0.32, 0.64, -0.34, 0.48, -0.58);
      chassisShape.lineTo(-0.48, -0.58);
      chassisShape.bezierCurveTo(-0.64, -0.34, -0.68, 0.32, -0.56, 0.56);
      const chassis = accMesh(makeBevelExtrude(chassisShape, 0.22, 0.04, 24), 0x334155, {
        roughness: 0.36,
        metalness: 0.64,
      });
      chassis.position.set(0, 0.12, -0.74);
      group.add(chassis);

      const coreRing = accMesh(new THREE.TorusGeometry(0.18, 0.042, 16, 36), 0x0ea5e9, {
        roughness: 0.14,
        metalness: 0.45,
        emissive: 0x0284c7,
        emissiveIntensity: 0.95,
      });
      coreRing.position.set(0, 0.24, -0.78);
      group.add(coreRing);

      refs.flames = [];
      refs.bloomSprites = [];
      const tankGeo = makeLathe(
        [
          [0.0, -0.56],
          [0.16, -0.54],
          [0.24, -0.44],
          [0.25, -0.1],
          [0.265, -0.06],
          [0.25, -0.02],
          [0.25, 0.36],
          [0.265, 0.4],
          [0.25, 0.44],
          [0.24, 0.66],
          [0.16, 0.8],
          [0.06, 0.88],
          [0.0, 0.9],
        ],
        44
      );
      const bellGeo = makeLathe(
        [
          [0.14, 0.0],
          [0.12, -0.1],
          [0.18, -0.22],
          [0.27, -0.36],
          [0.23, -0.36],
          [0.15, -0.22],
          [0.09, -0.1],
        ],
        36
      );
      const flameGeo = makeLathe(
        [
          [0.0, -0.82],
          [0.1, -0.58],
          [0.17, -0.26],
          [0.14, -0.04],
          [0.0, 0.0],
        ],
        28
      );
      const innerFlameGeo = makeLathe(
        [
          [0.0, -0.48],
          [0.06, -0.32],
          [0.095, -0.14],
          [0.075, -0.02],
          [0.0, 0.0],
        ],
        20
      );

      const bloomTex = getJetpackBloomTexture();
      const outerFlameMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const innerFlameMat = new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const bloomSpriteMat = new THREE.SpriteMaterial({
        map: bloomTex,
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });

      [-0.44, 0.44].forEach((tx) => {
        const tank = accMesh(tankGeo, 0xcbd5e1, { roughness: 0.24, metalness: 0.8 });
        tank.position.set(tx, 0.12, -0.84);
        const stripe = accMesh(new THREE.TorusGeometry(0.258, 0.036, 16, 40), 0xdc2626, {
          roughness: 0.4,
          metalness: 0.2,
        });
        stripe.rotation.x = Math.PI / 2;
        stripe.position.set(tx, 0.32, -0.84);
        const bell = accMesh(bellGeo, 0x1e293b, {
          roughness: 0.32,
          metalness: 0.78,
          doubleSided: true,
        });
        bell.position.set(tx, -0.44, -0.84);
        const flame = new THREE.Mesh(flameGeo, outerFlameMat);
        flame.position.set(tx, -0.78, -0.84);
        flame.visible = false;
        const innerCore = new THREE.Mesh(innerFlameGeo, innerFlameMat);
        innerCore.position.set(0, -0.02, 0);
        flame.add(innerCore);
        const bloom = new THREE.Sprite(bloomSpriteMat.clone());
        bloom.position.set(tx, -1.02, -0.84);
        bloom.scale.set(1.55, 2.05, 1);
        bloom.visible = false;
        const hose = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tx * 0.36, 0.36, -0.76),
          new THREE.Vector3(tx * 0.78, 0.62, -0.92),
          new THREE.Vector3(tx, 0.48, -0.84),
        ]);
        group.add(
          tank,
          stripe,
          bell,
          flame,
          bloom,
          accMesh(makeTaperedTubeGeo(hose, 20, 12, () => 0.038), 0x0f172a, {
            roughness: 0.55,
            metalness: 0.35,
          })
        );
        refs.flames?.push(flame);
        refs.bloomSprites?.push(bloom);
      });
      animType = "jetpack";
      break;
    }
  }
  return { group, animType, refs };
}

// ---------------- Shared R6 Body Geometry ----------------
function makeRoundedTaperedPartGeo(
  cx: number,
  cz: number,
  yMin: number,
  yMax: number,
  hwFn: (v: number) => number,
  hdFn: (v: number) => number,
  p = 0.36,
  q = 0.28,
  segU = 36,
  segV = 24
): THREE.BufferGeometry {
  const sgnPow = (val: number, e: number): number => Math.sign(val) * Math.pow(Math.abs(val), e);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segV; i++) {
    const t = i / segV;
    const phi = -Math.PI / 2 + t * Math.PI;
    const ny = sgnPow(Math.sin(phi), q);
    const rScale = i === 0 || i === segV ? 0.0005 : sgnPow(Math.cos(phi), q);
    const v = (ny + 1) * 0.5;
    const y = yMin + v * (yMax - yMin);
    const hw = hwFn(v);
    const hd = hdFn(v);
    for (let j = 0; j <= segU; j++) {
      const u = j / segU;
      const th = u * Math.PI * 2;
      const x = cx + hw * rScale * sgnPow(Math.cos(th), p);
      const z = cz + hd * rScale * sgnPow(Math.sin(th), p);
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let i = 0; i < segV; i++) {
    for (let j = 0; j < segU; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = b + 1;
      const d = a + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let j = 0; j <= segU; j++) {
    nrm.setXYZ(j, 0, -1, 0);
    nrm.setXYZ(segV * stride + j, 0, 1, 0);
  }
  nrm.needsUpdate = true;
  return geo;
}

function initR6Assets(): void {
  const headCurvePts: [number, number][] = [
    [0.0, 1.96],
    [0.34, 1.965],
    [0.49, 1.99],
    [0.575, 2.07],
    [0.598, 2.18],
    [0.6012, 2.24],
    [0.6012, 2.5],
    [0.6012, 2.76],
    [0.6012, 2.84],
    [0.592, 2.93],
    [0.55, 3.02],
    [0.46, 3.085],
    [0.31, 3.112],
    [0.0, 3.118],
  ];
  const headProfile: readonly (readonly [number, number])[] = [
    [0.084, 0.578],
    [0.18, 0.598],
    [0.24, 0.6012],
    [0.76, 0.6012],
    [0.84, 0.6012],
    [0.916, 0.593],
  ];
  const sampleHeadRadius = (y: number): number => {
    if (y <= headProfile[0][0]) return headProfile[0][1];
    for (let i = 0; i < headProfile.length - 1; i++) {
      const [y0, r0] = headProfile[i];
      const [y1, r1] = headProfile[i + 1];
      if (y <= y1) {
        const t = (y - y0) / (y1 - y0);
        return r0 + (r1 - r0) * t;
      }
    }
    return headProfile[headProfile.length - 1][1];
  };

  const fSegX = 20;
  const fSegY = 10;
  const halfAngle = (38 * Math.PI) / 180;
  const yTop = 0.9;
  const yBot = 0.11;
  const decalOffset = 0.011;
  const fPos: number[] = [];
  const fUv: number[] = [];
  const fIdx: number[] = [];
  for (let r = 0; r <= fSegY; r++) {
    const vr = r / fSegY;
    const ly = yTop + (yBot - yTop) * vr;
    const rad = sampleHeadRadius(ly) + decalOffset;
    for (let c = 0; c <= fSegX; c++) {
      const uc = c / fSegX;
      const theta = -halfAngle + halfAngle * 2 * uc;
      fPos.push(Math.sin(theta) * rad * 1.005, ly, Math.cos(theta) * rad);
      fUv.push(uc, 1 - vr);
    }
  }
  for (let r = 0; r < fSegY; r++) {
    for (let c = 0; c < fSegX; c++) {
      const a = r * (fSegX + 1) + c;
      const b = (r + 1) * (fSegX + 1) + c;
      const cIdx = b + 1;
      const d = a + 1;
      fIdx.push(a, b, d, b, cIdx, d);
    }
  }
  sharedFaceGeo = new THREE.BufferGeometry();
  sharedFaceGeo.setAttribute("position", new THREE.Float32BufferAttribute(fPos, 3));
  sharedFaceGeo.setAttribute("uv", new THREE.Float32BufferAttribute(fUv, 2));
  sharedFaceGeo.setIndex(fIdx);
  sharedFaceGeo.computeVertexNormals();

  const headLathe = makeLathe(headCurvePts, 56);
  const hp = headLathe.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    hp.setX(i, hp.getX(i) * 1.005);
  }
  hp.needsUpdate = true;
  headLathe.computeVertexNormals();

  sharedR6Parts = {
    Torso_00: makeRoundedTaperedPartGeo(
      0,
      0,
      0.0,
      2.0,
      (v) => 0.955 + v * 0.055 + 0.008 * Math.sin(v * Math.PI),
      (v) => 0.492 + 0.008 * Math.sin(v * Math.PI),
      0.25,
      0.21,
      40,
      26
    ),
    Head_01: headLathe,
    "Left Arm_02": makeRoundedTaperedPartGeo(
      1.5,
      0,
      0.0,
      2.0,
      (v) => 0.465 + v * 0.025 + 0.006 * Math.sin(v * Math.PI),
      (v) => 0.465 + 0.012 * Math.sin(v * Math.PI),
      0.28,
      0.23,
      32,
      22
    ),
    "Right Arm_03": makeRoundedTaperedPartGeo(
      -1.5,
      0,
      0.0,
      2.0,
      (v) => 0.465 + v * 0.025 + 0.006 * Math.sin(v * Math.PI),
      (v) => 0.465 + 0.012 * Math.sin(v * Math.PI),
      0.28,
      0.23,
      32,
      22
    ),
    "Left Leg_04": makeRoundedTaperedPartGeo(
      0.5,
      0,
      -2.0,
      0.0,
      (v) => 0.49 - v * 0.012 + 0.005 * Math.sin(v * Math.PI),
      (v) => 0.49 - v * 0.01,
      0.26,
      0.21,
      32,
      22
    ),
    "Right Leg_05": makeRoundedTaperedPartGeo(
      -0.5,
      0,
      -2.0,
      0.0,
      (v) => 0.49 - v * 0.012 + 0.005 * Math.sin(v * Math.PI),
      (v) => 0.49 - v * 0.01,
      0.26,
      0.21,
      32,
      22
    ),
  };
}

// ---------------- Facial Expression Renderer ----------------
function drawFaceExpression(ctx: CanvasRenderingContext2D, expr: string): void {
  ctx.save();
  ctx.scale(2, 2);
  ctx.translate(128, 128);

  const ink = "#111114";
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const drawEyeOval = (x: number, y: number, rx = 13, ry = 26): void => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const drawBrow = (x1: number, y1: number, x2: number, y2: number, w = 13): void => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const drawSmileCurve = (leftX = -68, rightX = 68, topY = 30, ctrlY = 148, w = 18): void => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(leftX, topY);
    ctx.quadraticCurveTo(0, ctrlY, rightX, topY);
    ctx.stroke();
  };

  switch (expr) {
    case "blink": {
      ctx.lineWidth = 15;
      [-39, 39].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 18, -52);
        ctx.lineTo(ex + 18, -52);
        ctx.stroke();
      });
      drawSmileCurve(-66, 66, 30, 142, 17);
      break;
    }
    case "grin": {
      drawEyeOval(-39, -56, 13, 25);
      drawEyeOval(39, -56, 13, 25);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-72, 22);
      ctx.quadraticCurveTo(0, 152, 72, 22);
      ctx.quadraticCurveTo(0, 34, -72, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-60, 48);
      ctx.quadraticCurveTo(0, 82, 60, 48);
      ctx.stroke();
      break;
    }
    case "cool": {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-86, -84, 76, 52);
      ctx.fillRect(10, -84, 76, 52);
      ctx.fillRect(-16, -74, 32, 15);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.moveTo(-76, -80);
      ctx.lineTo(-48, -80);
      ctx.lineTo(-76, -36);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(20, -80);
      ctx.lineTo(48, -80);
      ctx.lineTo(20, -36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-54, 62);
      ctx.quadraticCurveTo(18, 92, 64, 30);
      ctx.stroke();
      break;
    }
    case "wink": {
      drawEyeOval(-39, -56, 13, 26);
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.arc(39, -40, 21, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      drawSmileCurve(-68, 68, 30, 146, 18);
      break;
    }
    case "smug": {
      drawEyeOval(-39, -52, 13, 21);
      drawEyeOval(39, -52, 13, 21);
      drawBrow(-64, -88, -16, -78, 12);
      drawBrow(16, -78, 66, -98, 12);
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-56, 58);
      ctx.quadraticCurveTo(18, 92, 66, 26);
      ctx.stroke();
      break;
    }
    case "angry": {
      drawEyeOval(-39, -46, 14, 21);
      drawEyeOval(39, -46, 14, 21);
      drawBrow(-68, -86, -12, -58, 15);
      drawBrow(68, -86, 12, -58, 15);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-64, 78);
      ctx.quadraticCurveTo(0, 14, 64, 78);
      ctx.quadraticCurveTo(0, 88, -64, 78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-28, 52);
      ctx.lineTo(-28, 82);
      ctx.moveTo(0, 44);
      ctx.lineTo(0, 82);
      ctx.moveTo(28, 52);
      ctx.lineTo(28, 82);
      ctx.stroke();
      break;
    }
    case "surprised": {
      drawEyeOval(-39, -54, 15, 29);
      drawEyeOval(39, -54, 15, 29);
      drawBrow(-62, -96, -20, -100, 11);
      drawBrow(20, -100, 62, -96, 11);
      ctx.fillStyle = "#2b1318";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(0, 56, 28, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "happy": {
      ctx.lineWidth = 15;
      [-39, 39].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, -38, 22, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      });
      ctx.fillStyle = "rgba(244, 63, 94, 0.36)";
      ctx.beginPath();
      ctx.ellipse(-70, -4, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(70, -4, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#991b1b";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-68, 22);
      ctx.quadraticCurveTo(0, 152, 68, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "sleepy": {
      ctx.lineWidth = 15;
      [-39, 39].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, -56, 20, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      });
      ctx.fillStyle = "#2b1318";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.ellipse(0, 56, 18, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "hurt": {
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-62, -78);
      ctx.lineTo(-22, -52);
      ctx.lineTo(-62, -26);
      ctx.moveTo(62, -78);
      ctx.lineTo(22, -52);
      ctx.lineTo(62, -26);
      ctx.stroke();
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(-62, 56);
      ctx.quadraticCurveTo(-31, 28, 0, 56);
      ctx.quadraticCurveTo(31, 84, 62, 56);
      ctx.stroke();
      break;
    }
    case "ko": {
      ctx.lineWidth = 16;
      [-39, 39].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 20, -76);
        ctx.lineTo(ex + 20, -32);
        ctx.moveTo(ex + 20, -76);
        ctx.lineTo(ex - 20, -32);
        ctx.stroke();
      });
      ctx.fillStyle = "#2b1318";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(0, 58, 32, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "frozen": {
      drawEyeOval(-39, -52, 14, 24);
      drawEyeOval(39, -52, 14, 24);
      drawBrow(-64, -84, -22, -96, 12);
      drawBrow(22, -96, 64, -84, 12);
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#0c4a6e";
      ctx.lineWidth = 11;
      ctx.fillRect(-56, 36, 112, 42);
      ctx.strokeRect(-56, 36, 112, 42);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-28, 36);
      ctx.lineTo(-28, 78);
      ctx.moveTo(0, 36);
      ctx.lineTo(0, 78);
      ctx.moveTo(28, 36);
      ctx.lineTo(28, 78);
      ctx.stroke();
      break;
    }
    default: {
      drawEyeOval(-39, -56, 13, 26);
      drawEyeOval(39, -56, 13, 26);
      drawSmileCurve(-68, 68, 30, 148, 18);
      break;
    }
  }
  ctx.restore();
}

function getFaceTexture(expression = "smile"): THREE.CanvasTexture {
  const expr = VALID_FACES.has(expression) ? expression : "smile";
  const cached = faceTexCache.get(expr);
  if (cached) return cached;

  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    drawFaceExpression(ctx, expr);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  faceTexCache.set(expr, tex);
  return tex;
}

// ---------------- Rig Instance & Unarmed Animation ----------------
function createR6RigInstance(look: AvatarSkin): RigInternal {
  if (!sharedR6Parts || !sharedFaceGeo) {
    throw new Error("R6 assets failed to initialize");
  }
  const parts = sharedR6Parts;
  const initialFace = look.face && VALID_FACES.has(look.face) ? look.face : "smile";
  const initialHeadHex = parseColorHex(look.head, 0xfcd5b5);

  const mats: RigInternal["mats"] = {
    head: new THREE.MeshStandardMaterial({
      color: initialHeadHex,
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
    torso: new THREE.MeshStandardMaterial({
      color: parseColorHex(look.torso, 0x2563eb),
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
    leftArm: new THREE.MeshStandardMaterial({
      color: parseColorHex(look.leftArm, 0xfcd5b5),
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
    rightArm: new THREE.MeshStandardMaterial({
      color: parseColorHex(look.rightArm, 0xfcd5b5),
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
    leftLeg: new THREE.MeshStandardMaterial({
      color: parseColorHex(look.leftLeg, 0x334155),
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
    rightLeg: new THREE.MeshStandardMaterial({
      color: parseColorHex(look.rightLeg, 0x334155),
      roughness: 0.45,
      metalness: 0.07,
      side: THREE.DoubleSide,
    }),
  };

  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(initialFace),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    roughness: 0.52,
    metalness: 0.02,
    side: THREE.FrontSide,
  });

  const makePart = (
    name: R6PartName,
    pivot: readonly [number, number, number],
    mat: THREE.MeshStandardMaterial
  ): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(pivot[0], pivot[1], pivot[2]);
    const geo = parts[name].clone();
    geo.translate(-pivot[0], -pivot[1], -pivot[2]);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = false;
    g.add(m);
    return g;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 2.0, 0);
  root.add(bodyPivot);

  const torso = makePart("Torso_00", [0, 1, 0], mats.torso);
  const head = makePart("Head_01", [0, 2, 0], mats.head);
  const leftArm = makePart("Left Arm_02", [1.5, 1.5, 0], mats.leftArm);
  const rightArm = makePart("Right Arm_03", [-1.5, 1.5, 0], mats.rightArm);
  const leftLeg = makePart("Left Leg_04", [0.5, 0, 0], mats.leftLeg);
  const rightLeg = makePart("Right Leg_05", [-0.5, 0, 0], mats.rightLeg);

  head.position.set(0, 1.0, 0);
  const faceMesh = new THREE.Mesh(sharedFaceGeo, faceMat);
  faceMesh.castShadow = false;
  faceMesh.receiveShadow = false;
  faceMesh.renderOrder = 1;
  head.add(faceMesh);

  const hatGroup = new THREE.Group();
  const backGroup = new THREE.Group();
  head.add(hatGroup);
  torso.add(backGroup);

  leftArm.position.set(1.5, 0.5, 0);
  rightArm.position.set(-1.5, 0.5, 0);
  torso.add(head, leftArm, rightArm);
  bodyPivot.add(torso, leftLeg, rightLeg);

  const partGeos: THREE.BufferGeometry[] = [];
  [torso, head, leftArm, rightArm, leftLeg, rightLeg].forEach((g) => {
    g.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && obj.geometry !== sharedFaceGeo) {
        partGeos.push(obj.geometry);
      }
    });
  });

  let currentHeadHex = initialHeadHex;
  let currentFace = initialFace;
  let currentHat = "none";
  let currentBack = "none";
  let hatAnim: AccessoryInstance | null = null;
  let backAnim: AccessoryInstance | null = null;

  const applyFaceTexture = (hex: number | string | undefined, face: string): void => {
    if (hex !== undefined) {
      currentHeadHex = parseColorHex(hex, currentHeadHex);
      mats.head.color.setHex(currentHeadHex);
    }
    const nextFace = VALID_FACES.has(face) ? face : "smile";
    if (nextFace !== currentFace || !faceMat.map) {
      currentFace = nextFace;
      faceMat.map = getFaceTexture(currentFace);
      faceMat.needsUpdate = true;
    }
  };

  const applyAccessories = (hatId: string, backId: string): void => {
    const nextHat = VALID_HATS.has(hatId) ? hatId : "none";
    const nextBack = VALID_BACKS.has(backId) ? backId : "none";
    if (nextHat !== currentHat) {
      currentHat = nextHat;
      clearAccessoryGroup(hatGroup);
      hatAnim = buildHatAccessory(currentHat);
      if (hatAnim) hatGroup.add(hatAnim.group);
    }
    if (nextBack !== currentBack) {
      currentBack = nextBack;
      clearAccessoryGroup(backGroup);
      backAnim = buildBackAccessory(currentBack);
      if (backAnim) backGroup.add(backAnim.group);
    }
  };

  applyAccessories(look.hat ?? "none", look.back ?? "none");

  const dispose = (): void => {
    Object.values(mats).forEach((m) => m.dispose());
    faceMat.dispose();
    clearAccessoryGroup(hatGroup);
    clearAccessoryGroup(backGroup);
    partGeos.forEach((g) => g.dispose());
  };

  return {
    root,
    bodyPivot,
    torso,
    head,
    faceMesh,
    faceMat,
    hatGroup,
    backGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    mats,
    applyFaceTexture,
    applyAccessories,
    getHatAnim: () => hatAnim,
    getBackAnim: () => backAnim,
    getFace: () => currentFace,
    getHeadHex: () => currentHeadHex,
    dispose,
  };
}

function animateEntityRig(ent: RigState, rig: RigInternal, dt: number): void {
  ent.animTime += dt;
  const t = ent.animTime;
  const hSpeed = Math.hypot(ent.vel.x, ent.vel.z);

  let tY = 1.0;
  let tRX = 0;
  let tRY = 0;
  let tRZ = 0;
  let hRX = 0;
  let hRY = 0;
  let hRZ = 0;
  let lAX = 0;
  let lAZ = 0;
  let rAX = -0.25;
  let rAZ = -0.05;
  let lLX = 0;
  let rLX = 0;
  let flipX = 0;
  let hitShakeX = 0;

  let desiredFace = VALID_FACES.has(ent.face) ? ent.face : "smile";
  if (!ent.alive) {
    desiredFace = "ko";
  } else if (ent.frozen) {
    desiredFace = "frozen";
  } else if (ent.hitFlash > 0) {
    desiredFace = "hurt";
  } else if (ent.emote === "wave" || ent.emote === "dance" || ent.emote === "flip") {
    desiredFace = "happy";
  } else if (!ent.grounded && !ent.flying && !ent.climbing && ent.vel.y < -42) {
    desiredFace = "surprised";
  } else if (!ent.flying && desiredFace !== "cool" && desiredFace !== "wink" && desiredFace !== "sleepy") {
    const blinkCycle = (t + ent.blinkOffset) % 4.2;
    if (blinkCycle > 4.06) desiredFace = "blink";
  }
  if (rig.getFace() !== desiredFace) {
    rig.applyFaceTexture(rig.getHeadHex(), desiredFace);
  }

  if (ent.frozen) {
    hitShakeX = Math.sin(t * 54) * 0.045;
    tRX = 0.04;
    lAX = -0.45;
    lAZ = 0.14;
    rAX = -0.45;
    rAZ = -0.14;
    lLX = 0.06;
    rLX = -0.06;
  } else if (ent.emote === "flip") {
    ent.emoteTimer += dt;
    const p = Math.min(1, ent.emoteTimer / 0.72);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    flipX = -eased * Math.PI * 2;
    const tuck = Math.sin(p * Math.PI);
    lAX = -1.6 - tuck * 1.1;
    rAX = -1.6 - tuck * 1.1;
    lLX = 0.35 + tuck * 0.55;
    rLX = 0.35 + tuck * 0.55;
    tY = 1.0 + tuck * 0.25;
    if (p >= 1) ent.emote = null;
  } else if (ent.emote === "wave") {
    const w = Math.sin(t * 11.5);
    tY = 1.0 + Math.abs(Math.sin(t * 5.75)) * 0.06;
    tRZ = -0.09 + w * 0.03;
    tRY = 0.12;
    rAX = -2.92;
    rAZ = -0.36 + w * 0.38;
    lAX = 0.08;
    lAZ = 0.18;
    hRZ = 0.12;
    hRY = -0.12;
  } else if (ent.emote === "dance") {
    const beat = t * 9.8;
    const half = beat * 0.5;
    tY = 1.0 + Math.abs(Math.sin(beat)) * 0.32;
    tRY = Math.sin(half) * 0.42;
    tRZ = Math.cos(half) * 0.14;
    tRX = Math.sin(beat) * 0.08;
    hRY = -tRY * 0.8;
    hRZ = -tRZ * 0.7;
    hRX = Math.sin(beat) * 0.1;
    lAX = -1.55 + Math.sin(beat) * 1.05;
    rAX = -1.55 - Math.sin(beat) * 1.05;
    lAZ = 0.28 + Math.cos(half) * 0.2;
    rAZ = -0.28 + Math.cos(half) * 0.2;
    lLX = Math.sin(beat) * 0.48;
    rLX = -lLX;
  } else if (ent.flying) {
    const speedRatio = Math.min(1, hSpeed / ent.flySpeed);
    const hover = Math.sin(t * 3.4) * 0.24 * (1 - speedRatio * 0.75);
    const tilt = ent.flyPitch !== undefined ? ent.flyPitch : speedRatio * 0.88;
    tY = 1.0 + hover;
    tRX = 0.16 + tilt * 0.98;
    tRZ = ent.turnBank * 1.6;
    lAX = 0.32 + speedRatio * 0.62;
    rAX = 0.32 + speedRatio * 0.62;
    lAZ = 0.48 - speedRatio * 0.32;
    rAZ = -0.48 + speedRatio * 0.32;
    lLX = 0.26 + speedRatio * 0.42 + Math.sin(t * 2.8) * 0.07;
    rLX = 0.18 + speedRatio * 0.42 - Math.sin(t * 2.8) * 0.07;
    hRX = -tilt * 0.72;
  } else if (ent.climbing) {
    if (Math.abs(ent.vel.y) > 0.5) ent.climbPhase += dt * 11.2;
    const cp = ent.climbPhase;
    lAX = -2.48 + Math.sin(cp) * 0.58;
    rAX = -2.48 - Math.sin(cp) * 0.58;
    lAZ = 0.14;
    rAZ = -0.14;
    lLX = -Math.sin(cp) * 0.58;
    rLX = Math.sin(cp) * 0.58;
    tRX = 0.14;
    tRZ = Math.sin(cp) * 0.06;
    hRX = ent.vel.y > 0.5 ? -0.25 : ent.vel.y < -0.5 ? 0.2 : 0;
  } else if (!ent.grounded) {
    const rising = ent.vel.y > 4;
    const fastFall = ent.vel.y < -42;
    const flail = fastFall ? Math.sin(t * 14) * 0.22 : 0;
    lAX = rising ? -2.95 : -Math.PI + flail * 0.7;
    rAX = -Math.PI - flail * 0.7;
    lAZ = 0.16 + (fastFall ? 0.25 : 0);
    rAZ = -0.16 - (fastFall ? 0.25 : 0);
    lLX = rising ? -0.18 : 0.14 + flail;
    rLX = rising ? 0.22 : -0.08 - flail;
    tRX = rising ? -0.08 : fastFall ? 0.14 : 0.04;
    hRX = rising ? -0.12 : 0.08;
  } else if (hSpeed > 0.7) {
    const isRunning = ent.sprinting || hSpeed > ent.walkSpeed * 1.28;
    const targetRun = isRunning ? 1 : 0;
    ent.runBlend += (targetRun - ent.runBlend) * (1 - Math.exp(-10 * dt));
    const rb = ent.runBlend;

    const sn = Math.min(1.8, hSpeed / 14.5);
    const walkRate = 8.8 * sn + 1.5;
    const runRate = Math.min(17.2, 11.8 + hSpeed * 0.14);
    ent.walkPhase += dt * THREE.MathUtils.lerp(walkRate, runRate, rb);
    const w = ent.walkPhase;
    const wAmp = 0.78 * Math.min(1.4, sn);

    const wLLX = -Math.sin(w) * wAmp;
    const wRLX = Math.sin(w) * wAmp;
    const wLAX = Math.sin(w - 0.2) * wAmp * 1.08;
    const wRAX = -Math.sin(w - 0.2) * wAmp * 1.08;
    const wLAZ = 0.1;
    const wRAZ = -0.1;
    const wTY = 1.0 + Math.abs(Math.cos(w)) * 0.17 * Math.min(1.3, sn) - ent.landDip;
    const wTRX = 0.11 * Math.min(1.6, sn);
    const wTRY = Math.sin(w) * 0.11;
    const wTRZ = ent.turnBank * 1.15;
    const wHRY = -Math.sin(w - 0.35) * 0.1;
    const wHRX = -0.05 * Math.min(1.2, sn);

    const rLLX = -(Math.sin(w) * 1.16 + Math.sin(w * 2) * 0.12);
    const rRLX = Math.sin(w) * 1.16 - Math.sin(w * 2) * 0.12;
    const rLAX = Math.sin(w - 0.22) * 1.24 - 0.18;
    const rRAX = -Math.sin(w - 0.22) * 1.24 - 0.18;
    const rLAZ = 0.18;
    const rRAZ = -0.18;
    const rTY = 0.96 + Math.abs(Math.sin(w)) * 0.26 - ent.landDip;
    const rTRX = 0.36 + Math.cos(w * 2) * 0.04;
    const rTRY = Math.sin(w) * 0.22;
    const rTRZ = ent.turnBank * 1.9 + Math.cos(w) * 0.06;
    const rHRY = -rTRY * 0.72;
    const rHRX = -rTRX * 0.8;
    const rHRZ = -rTRZ * 0.45;

    lLX = THREE.MathUtils.lerp(wLLX, rLLX, rb);
    rLX = THREE.MathUtils.lerp(wRLX, rRLX, rb);
    lAX = THREE.MathUtils.lerp(wLAX, rLAX, rb);
    rAX = THREE.MathUtils.lerp(wRAX, rRAX, rb);
    lAZ = THREE.MathUtils.lerp(wLAZ, rLAZ, rb);
    rAZ = THREE.MathUtils.lerp(wRAZ, rRAZ, rb);
    tY = THREE.MathUtils.lerp(wTY, rTY, rb);
    tRX = THREE.MathUtils.lerp(wTRX, rTRX, rb);
    tRY = THREE.MathUtils.lerp(wTRY, rTRY, rb);
    tRZ = THREE.MathUtils.lerp(wTRZ, rTRZ, rb);
    hRY = THREE.MathUtils.lerp(wHRY, rHRY, rb);
    hRX = THREE.MathUtils.lerp(wHRX, rHRX, rb);
    hRZ = THREE.MathUtils.lerp(0, rHRZ, rb);
  } else {
    ent.runBlend *= Math.max(0, 1 - 10 * dt);
    const breath = Math.sin(t * 2.5);
    tY = 1.0 + breath * 0.055 - ent.landDip;
    tRX = breath * 0.02;
    rAX = breath * 0.045;
    lAX = -breath * 0.045;
    lAZ = 0.08 + breath * 0.02;
    rAZ = -0.08 - breath * 0.02;
    hRY = Math.sin(t * 0.85) * 0.18;
    hRX = Math.sin(t * 1.3) * 0.04;
  }

  if (ent.hitFlash > 0) {
    tRX -= 0.18;
    hRX -= 0.12;
  }

  ent.squash += (1 - ent.squash) * (1 - Math.exp(-13 * dt));
  ent.landDip += (0 - ent.landDip) * (1 - Math.exp(-11 * dt));

  const la = 1 - Math.exp(-18 * dt);
  const spineLa = 1 - Math.exp(-10 * dt);
  rig.bodyPivot.rotation.x =
    ent.emote === "flip" ? flipX : THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0, la);
  rig.torso.position.y = THREE.MathUtils.lerp(rig.torso.position.y, tY, la);
  rig.torso.position.x = hitShakeX;
  rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, tRX, spineLa);
  rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, tRY, spineLa);
  rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, tRZ, spineLa);
  rig.head.rotation.set(
    THREE.MathUtils.lerp(rig.head.rotation.x, hRX, la),
    THREE.MathUtils.lerp(rig.head.rotation.y, hRY, la),
    THREE.MathUtils.lerp(rig.head.rotation.z, hRZ, la)
  );
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, lAX, la);
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, lAZ, la);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, rAX, la);
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, rAZ, la);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, lLX, la);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, rLX, la);

  if (ent.hitFlash > 0) {
    ent.hitFlash -= dt;
    const em = ent.hitFlash > 0 ? 0xffffff : ent.frozen ? 0x38bdf8 : 0x000000;
    const ei = ent.hitFlash > 0 ? 0.55 : ent.frozen ? 0.42 : 0;
    Object.values(rig.mats).forEach((m) => {
      m.emissive.setHex(em);
      m.emissiveIntensity = ei;
    });
  } else if (ent.frozen) {
    Object.values(rig.mats).forEach((m) => {
      m.emissive.setHex(0x38bdf8);
      m.emissiveIntensity = 0.42;
    });
  } else {
    Object.values(rig.mats).forEach((m) => {
      if (m.emissiveIntensity !== 0) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    });
  }

  const hatAnim = rig.getHatAnim();
  if (hatAnim) {
    if (hatAnim.animType === "halo" && hatAnim.refs.ring) {
      hatAnim.refs.ring.position.y = 1.42 + Math.sin(t * 2.8) * 0.07;
      hatAnim.refs.ring.rotation.z = t * 0.9;
    } else if (hatAnim.animType === "bandana" && hatAnim.refs.tails) {
      const flutter = Math.min(0.65, hSpeed * 0.025);
      hatAnim.refs.tails.rotation.x =
        flutter + Math.sin(t * (5 + hSpeed * 0.45)) * (0.08 + flutter * 0.35);
    }
  }

  const backAnim = rig.getBackAnim();
  if (backAnim) {
    if (backAnim.animType === "cape" && backAnim.refs.pivot) {
      const targetAngle = Math.min(
        1.05,
        0.08 + hSpeed * 0.032 + (ent.flying ? 0.35 : 0) + (!ent.grounded && ent.vel.y < -5 ? 0.3 : 0)
      );
      const wave = Math.sin(t * (4.2 + hSpeed * 0.3)) * (0.04 + Math.min(0.14, hSpeed * 0.008));
      backAnim.refs.pivot.rotation.x = THREE.MathUtils.lerp(
        backAnim.refs.pivot.rotation.x,
        targetAngle + wave,
        1 - Math.exp(-10 * dt)
      );
    } else if (backAnim.animType === "wings" && backAnim.refs.leftWing && backAnim.refs.rightWing) {
      const active = ent.flying || !ent.grounded;
      const flap = Math.sin(t * (active ? 9.5 : 2.6)) * (active ? 0.36 : 0.12);
      const baseOpen = ent.flying ? 0.38 : 0.22;
      backAnim.refs.leftWing.rotation.y = baseOpen + flap;
      backAnim.refs.rightWing.rotation.y = -(baseOpen + flap);
    } else if (backAnim.animType === "jetpack" && backAnim.refs.flames) {
      const thrusting = ent.flying || (!ent.grounded && ent.vel.y > 2);
      backAnim.refs.flames.forEach((f, idx) => {
        f.visible = thrusting;
        const pulse = 0.78 + Math.random() * 0.78;
        if (thrusting) {
          f.scale.set(0.92 + Math.random() * 0.22, pulse, 0.92 + Math.random() * 0.22);
        }
        const b = backAnim.refs.bloomSprites?.[idx];
        if (b) {
          b.visible = thrusting;
          if (thrusting) {
            b.scale.set(1.45 + pulse * 0.38, 1.85 + pulse * 0.65, 1);
            b.material.opacity = 0.62 + Math.random() * 0.32;
          }
        }
      });
    }
  }

  rig.root.position.copy(ent.pos);
  rig.root.rotation.y = ent.yaw;
  const sx = 1 / Math.sqrt(Math.max(0.01, ent.squash));
  rig.root.scale.set(sx, ent.squash, sx);
}

export function createOriginalRig(skin: AvatarSkin): OriginalRigInstance {
  ensureAssets();
  const rig = createR6RigInstance(skin);

  const ent: RigState = {
    pos: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    vel: new THREE.Vector3(0, 0, 0),
    grounded: true,
    face: skin.face ?? "smile",
    walkPhase: 0,
    climbPhase: 0,
    runBlend: 0,
    landDip: 0,
    squash: 1,
    turnBank: 0,
    animTime: 0,
    walkSpeed: 16,
    flySpeed: 56,
    sprinting: false,
    alive: true,
    frozen: false,
    flying: false,
    climbing: false,
    emote: null,
    emoteTimer: 0,
    blinkOffset: 0,
    hitFlash: 0,
  };

  return {
    root: rig.root,
    updateAnimation(dt, speed, grounded, vx = 0, vz = 0, vy = 0, yaw = 0) {
      ent.grounded = grounded;
      ent.vel.set(vx, vy, vz);
      ent.yaw = yaw;
      ent.sprinting = speed > ent.walkSpeed * 1.28;
      animateEntityRig(ent, rig, dt);
    },
    dispose() {
      rig.dispose();
    },
  };
}
