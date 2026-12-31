import * as THREE from "three";

// Outward-popping 4x4 stud texture, checkered stone tiles, and procedural spawn pad emblem.
let studMaskCanvas: HTMLCanvasElement | null = null;

export function getStudMask(): HTMLCanvasElement | null {
  if (studMaskCanvas) return studMaskCanvas;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);

  // Light direction: top-left -> bright top-left bevel, dark bottom-right rim & drop shadow
  const cell = size / 4; // 64px per stud
  const studW = 34;
  const rad = 6.5;

  const roundRectPath = (x: number, y: number, w: number, h: number, r: number): void => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * cell + (cell - studW) / 2;
      const y = row * cell + (cell - studW) / 2;

      ctx.save();
      roundRectPath(x + 2.5, y + 2.5, studW, studW, rad);
      ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(x, y, studW, studW, rad);
      const bevelGrad = ctx.createLinearGradient(x, y, x + studW, y + studW);
      bevelGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.56)");
      bevelGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.14)");
      bevelGrad.addColorStop(0.55, "rgba(0, 0, 0, 0.12)");
      bevelGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.52)");
      ctx.fillStyle = bevelGrad;
      ctx.fill();
      ctx.restore();

      const inset = 4.2;
      ctx.save();
      roundRectPath(x + inset, y + inset, studW - inset * 2, studW - inset * 2, rad * 0.58);
      const capGrad = ctx.createLinearGradient(
        x + inset,
        y + inset,
        x + studW - inset,
        y + studW - inset
      );
      capGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.14)");
      capGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.08)");
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.restore();
    }
  }

  studMaskCanvas = c;
  return c;
}

const baseColorTexCache = new Map<string, THREE.CanvasTexture>();

export function getBaseStudTexture(hexStr: string): THREE.CanvasTexture {
  const cached = baseColorTexCache.get(hexStr);
  if (cached) return cached;

  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  if (ctx) {
    ctx.fillStyle = hexStr;
    ctx.fillRect(0, 0, size, size);
    const mask = getStudMask();
    if (mask) ctx.drawImage(mask, 0, 0);
  }
  tex.needsUpdate = true;

  baseColorTexCache.set(hexStr, tex);
  return tex;
}

let arenaTileTexCache: THREE.CanvasTexture | null = null;

export function getArenaTileTexture(): THREE.CanvasTexture {
  if (arenaTileTexCache) return arenaTileTexCache;

  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  if (ctx) {
    const half = size / 2;
    const colors: readonly (readonly string[])[] = [
      ["#8b8783", "#625e5a"],
      ["#625e5a", "#8b8783"],
    ];
    ctx.fillStyle = "#3b3734";
    ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 2; col++) {
        const x = col * half;
        const y = r * half;
        const pad = 4;
        ctx.fillStyle = colors[r][col];
        ctx.fillRect(x + pad, y + pad, half - pad * 2, half - pad * 2);
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.fillRect(x + pad, y + pad, half - pad * 2, 5);
        ctx.fillRect(x + pad, y + pad, 5, half - pad * 2);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.fillRect(x + pad, y + half - pad - 5, half - pad * 2, 5);
        ctx.fillRect(x + half - pad - 5, y + pad, 5, half - pad * 2);
      }
    }

    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 650; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gs = 1 + rand() * 3;
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(gx, gy, gs, gs);
    }

    const mask = getStudMask();
    if (mask) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          ctx.drawImage(mask, tx * half, ty * half, half, half);
        }
      }
      ctx.restore();
    }
  }

  tex.needsUpdate = true;
  arenaTileTexCache = tex;
  return tex;
}

export function makeSpawnTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Matte architectural dark slate base
    ctx.fillStyle = "#141416";
    ctx.fillRect(0, 0, size, size);

    // Subtle precision micro-grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let g = 32; g < size; g += 32) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }

    // Outer hairline border
    ctx.strokeStyle = "#2e2e33";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    // Crisp corner brackets
    const bLen = 26;
    const bPad = 18;
    ctx.strokeStyle = "#e4e4e7";
    ctx.lineWidth = 4;
    const corners: Array<[number, number, number, number]> = [
      [bPad, bPad, 1, 1],
      [size - bPad, bPad, -1, 1],
      [bPad, size - bPad, 1, -1],
      [size - bPad, size - bPad, -1, -1],
    ];
    for (const [x, y, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x + dx * bLen, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * bLen);
      ctx.stroke();
    }

    // Minimalist hairline emerald spawn ring
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.stroke();

    // Inner subtle ring
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.stroke();

    // Original cleaved-hexagon emblem
    const drawHex = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    ctx.fillStyle = "#fafafa";
    drawHex(44);
    ctx.fill();

    // Inner dark hex facet
    ctx.fillStyle = "#141416";
    drawHex(24);
    ctx.fill();

    // Crisp diagonal cleave slice through the center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 6);
    ctx.fillStyle = "#141416";
    ctx.fillRect(-56, -5.5, 112, 11);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
