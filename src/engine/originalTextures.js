import * as THREE from "three";

// Outward-popping 4x4 stud texture (restored per user request), checkered stone tiles, and original compass-blade spawn pad
    let studMaskCanvas = null;
    function getStudMask() {
      if (studMaskCanvas) return studMaskCanvas;
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, size, size);

      // Outward-popping (convex raised) 4x4 square studs
      // Light direction: TOP-LEFT -> bright top-left bevel, dark bottom-right rim & outer drop shadow
      const cell = size / 4; // 64px per stud
      const studW = 34;
      const rad = 6.5;

      const roundRectPath = (x, y, w, h, r) => {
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
          ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
          ctx.fill();
          ctx.restore();

          ctx.save();
          roundRectPath(x, y, studW, studW, rad);
          const bevelGrad = ctx.createLinearGradient(x, y, x + studW, y + studW);
          bevelGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.56)');
          bevelGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)');
          bevelGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.12)');
          bevelGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.52)');
          ctx.fillStyle = bevelGrad;
          ctx.fill();
          ctx.restore();

          const inset = 4.2;
          ctx.save();
          roundRectPath(x + inset, y + inset, studW - inset * 2, studW - inset * 2, rad * 0.58);
          const capGrad = ctx.createLinearGradient(x + inset, y + inset, x + studW - inset, y + studW - inset);
          capGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.14)');
          capGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.08)');
          ctx.fillStyle = capGrad;
          ctx.fill();
          ctx.restore();
        }
      }

      studMaskCanvas = c;
      return c;
    }

    const baseColorTexCache = new Map();
    function getBaseStudTexture(hexStr) {
      if (baseColorTexCache.has(hexStr)) return baseColorTexCache.get(hexStr);
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      ctx.fillStyle = hexStr;
      ctx.fillRect(0, 0, size, size);
      const mask = getStudMask();
      if (mask) ctx.drawImage(mask, 0, 0);
      tex.needsUpdate = true;

      baseColorTexCache.set(hexStr, tex);
      return tex;
    }

    // Checkered stone fighting-deck floor tiles with crisp 4x4 stud overlay
    let arenaTileTexCache = null;
    function getArenaTileTexture() {
      if (arenaTileTexCache) return arenaTileTexCache;
      const size = 512;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const half = size / 2;
      const colors = [
        ['#8b8783', '#625e5a'],
        ['#625e5a', '#8b8783']
      ];
      ctx.fillStyle = '#3b3734';
      ctx.fillRect(0, 0, size, size);
      for (let r = 0; r < 2; r++) {
        for (let col = 0; col < 2; col++) {
          const x = col * half, y = r * half;
          const pad = 4;
          ctx.fillStyle = colors[r][col];
          ctx.fillRect(x + pad, y + pad, half - pad * 2, half - pad * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x + pad, y + pad, half - pad * 2, 5);
          ctx.fillRect(x + pad, y + pad, 5, half - pad * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(x + pad, y + half - pad - 5, half - pad * 2, 5);
          ctx.fillRect(x + half - pad - 5, y + pad, 5, half - pad * 2);
        }
      }
      let seed = 1337;
      const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (let i = 0; i < 650; i++) {
        const gx = rand() * size, gy = rand() * size, gs = 1 + rand() * 3;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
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
      tex.needsUpdate = true;
      arenaTileTexCache = tex;
      return tex;
    }

    // Original procedural Spawn Pad emblem: compass rose + crossed blades in forged slate & gold
    function makeSpawnTexture() {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const cx = size / 2, cy = size / 2;

      ctx.fillStyle = '#d6d2cc';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, size - 10, size - 10);
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, size - 28, size - 28);

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, 82, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 66, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -96);
        ctx.lineTo(16, -24);
        ctx.lineTo(0, -14);
        ctx.lineTo(-16, -24);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      [-Math.PI / 4, Math.PI / 4].forEach(ang => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(0, -54);
        ctx.lineTo(7, -38);
        ctx.lineTo(5, 22);
        ctx.lineTo(-5, 22);
        ctx.lineTo(-7, -38);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d9a441';
        ctx.fillRect(-16, 18, 32, 6);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-4, 24, 8, 18);
        ctx.beginPath();
        ctx.arc(0, 44, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }


export { getStudMask, getBaseStudTexture, getArenaTileTexture, makeSpawnTexture };
