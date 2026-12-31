import * as THREE from "three";

export interface SpriteHandle {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  dispose: () => void;
}

export function createNameTagSprite(rawName: string): SpriteHandle | null {
  const name = rawName.trim().slice(0, 24) || "Player";
  const canvas = document.createElement("canvas");
  const tmpCtx = canvas.getContext("2d");
  if (!tmpCtx) return null;

  const fontSize = 26;
  const padX = 18;
  const padY = 9;
  tmpCtx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const textW = Math.ceil(tmpCtx.measureText(name).width);

  const w = Math.max(80, Math.min(380, textW + padX * 2));
  const h = fontSize + padY * 2;
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(r, 1);
  ctx.lineTo(w - r, 1);
  ctx.arcTo(w - 1, 1, w - 1, h - 1, r - 1);
  ctx.arcTo(w - 1, h - 1, 1, h - 1, r - 1);
  ctx.arcTo(1, h - 1, 1, 1, r - 1);
  ctx.arcTo(1, 1, w - r, 1, r - 1);
  ctx.closePath();

  ctx.fillStyle = "rgba(10, 10, 12, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#fafafa";
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, w / 2, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });

  const sprite = new THREE.Sprite(material);
  const spriteH = 0.62;
  sprite.scale.set(spriteH * (w / h), spriteH, 1);
  sprite.renderOrder = 998;

  return {
    sprite,
    texture,
    dispose: () => {
      sprite.parent?.remove(sprite);
      material.dispose();
      texture.dispose();
    },
  };
}

export function createChatBubbleSprite(rawText: string): SpriteHandle | null {
  const text = rawText.trim().slice(0, 120);
  if (!text) return null;

  const canvas = document.createElement("canvas");
  const maxW = 512;
  const padX = 28;
  const padY = 18;
  const fontSize = 28;
  const lineH = 36;
  const tmpCtx = canvas.getContext("2d");
  if (!tmpCtx) return null;

  tmpCtx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (tmpCtx.measureText(test).width > maxW - padX * 2 && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const visibleLines = lines.slice(0, 3);
  const widest = Math.max(90, ...visibleLines.map((l) => tmpCtx.measureText(l).width));

  const w = Math.min(maxW, Math.ceil(widest + padX * 2));
  const bubbleH = visibleLines.length * lineH + padY * 2;
  const tailH = 16;
  canvas.width = w;
  canvas.height = bubbleH + tailH;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const r = 18;
  ctx.beginPath();
  ctx.moveTo(r, 2);
  ctx.lineTo(w - r, 2);
  ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
  ctx.lineTo(w - 2, bubbleH - r);
  ctx.quadraticCurveTo(w - 2, bubbleH - 2, w - r, bubbleH - 2);
  ctx.lineTo(w / 2 + 12, bubbleH - 2);
  ctx.lineTo(w / 2, bubbleH + tailH - 2);
  ctx.lineTo(w / 2 - 12, bubbleH - 2);
  ctx.lineTo(r, bubbleH - 2);
  ctx.quadraticCurveTo(2, bubbleH - 2, 2, bubbleH - r);
  ctx.lineTo(2, r);
  ctx.quadraticCurveTo(2, 2, r, 2);
  ctx.closePath();

  ctx.fillStyle = "rgba(250, 250, 250, 0.96)";
  ctx.fill();
  ctx.strokeStyle = "rgba(24, 24, 27, 0.3)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#18181b";
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  visibleLines.forEach((line, i) => {
    ctx.fillText(line, w / 2, padY + lineH * i + lineH / 2);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });

  const sprite = new THREE.Sprite(material);
  const spriteH = 0.85 + visibleLines.length * 0.28;
  sprite.scale.set(spriteH * (w / canvas.height), spriteH, 1);
  sprite.renderOrder = 999;

  return {
    sprite,
    texture,
    dispose: () => {
      sprite.parent?.remove(sprite);
      material.dispose();
      texture.dispose();
    },
  };
}
