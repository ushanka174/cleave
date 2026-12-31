import * as THREE from "three";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  for (let i = 0; i < 4; i++) {
    v += amp * noise2(x, y);
    x *= 2.04;
    y *= 2.04;
    amp *= 0.5;
  }
  return v;
}

export interface SkyHandle {
  sun: THREE.DirectionalLight;
  sunDir: THREE.Vector3;
  dispose: () => void;
}

export function applyClearBlueSky(
  scene: THREE.Scene,
  sunDirection = new THREE.Vector3(0.45, 0.72, 0.52)
): SkyHandle {
  const size = 256;
  const sunDir = sunDirection.clone().normalize();
  const faceDirs: Array<(u: number, v: number) => [number, number, number]> = [
    (u, v) => [1, -v, -u],
    (u, v) => [-1, -v, u],
    (u, v) => [u, 1, v],
    (u, v) => [u, -1, -v],
    (u, v) => [u, -v, 1],
    (u, v) => [-u, -v, -1],
  ];

  const faces: HTMLCanvasElement[] = [];

  for (let f = 0; f < 6; f++) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    const dirFn = faceDirs[f];

    for (let py = 0; py < size; py++) {
      const v = ((py + 0.5) / size) * 2 - 1;
      for (let px = 0; px < size; px++) {
        const u = ((px + 0.5) / size) * 2 - 1;
        const raw = dirFn(u, v);
        const len = Math.hypot(raw[0], raw[1], raw[2]) || 1;
        const dx = raw[0] / len;
        const dy = raw[1] / len;
        const dz = raw[2] / len;

        let r: number;
        let g: number;
        let b: number;

        if (dy >= 0) {
          const h = Math.pow(clamp01(dy), 0.55);
          if (h < 0.35) {
            const t = h / 0.35;
            r = lerp(216, 108, t);
            g = lerp(238, 184, t);
            b = lerp(255, 255, t);
          } else {
            const t = (h - 0.35) / 0.65;
            r = lerp(108, 30, t);
            g = lerp(184, 111, t);
            b = lerp(255, 217, t);
          }
        } else {
          const t = clamp01(-dy * 1.45);
          r = lerp(216, 162, t);
          g = lerp(238, 198, t);
          b = lerp(255, 232, t);
        }

        if (dy > 0.04) {
          const invY = 1 / (dy + 0.18);
          const cl = fbm(dx * invY * 1.35 + 4.2, dz * invY * 1.35 - 1.7);
          const clMask = clamp01((cl - 0.49) * 3.6) * clamp01((dy - 0.04) * 6.5);
          const shade = clamp01(0.75 + 0.25 * Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z));
          r = lerp(r, 248 * shade + 7, clMask * 0.85);
          g = lerp(g, 251 * shade + 4, clMask * 0.85);
          b = lerp(b, 255, clMask * 0.85);
        }

        const sDot = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z;
        if (sDot > 0) {
          const halo = Math.pow(sDot, 20) * 0.25 + Math.pow(sDot, 160) * 0.55;
          r += halo * 255;
          g += halo * 250;
          b += halo * 232;
        }

        const idx = (py * size + px) * 4;
        data[idx] = Math.min(255, Math.max(0, r));
        data[idx + 1] = Math.min(255, Math.max(0, g));
        data[idx + 2] = Math.min(255, Math.max(0, b));
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    faces.push(canvas);
  }

  const cubeTex = new THREE.CubeTexture(faces);
  cubeTex.colorSpace = THREE.SRGBColorSpace;
  cubeTex.needsUpdate = true;
  scene.background = cubeTex;

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x6b7280, 0.92));
  const sun = new THREE.DirectionalLight(0xffffff, 1.35);
  sun.position.copy(sunDir.clone().multiplyScalar(80));
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 220;
  const half = 48;
  sun.shadow.camera.left = -half;
  sun.shadow.camera.right = half;
  sun.shadow.camera.top = half;
  sun.shadow.camera.bottom = -half;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  return {
    sun,
    sunDir,
    dispose: () => {
      cubeTex.dispose();
    },
  };
}
