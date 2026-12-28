// Procedural outward-popping 4x4 classic Roblox studs, checkered SFOTH stone tiles, and spawn decal
    // ---------------- Embedded Textures (Spawn Decal + Sword) ----------------
    const spawnDecalImg = new Image();
    const pendingSpawns = [];
    spawnDecalImg.onload = () => { pendingSpawns.forEach(fn => fn()); pendingSpawns.length = 0; };
    spawnDecalImg.src = SPAWN_DECAL_SRC;

    // Cache procedural outward-popping 4x4 classic Roblox stud mask once for instant generation across all 568 SFOTH blocks
    let studMaskCanvas = null;
    function getStudMask() {
      if (studMaskCanvas) return studMaskCanvas;
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, size, size);

      // Authentic classic 2008-2012 Roblox 4x4 outward-popping (convex raised) square studs
      // Light direction: TOP-LEFT -> bright top-left bevel, dark bottom-right rim & outer drop shadow
      const cell = size / 4; // 64px per stud
      const studW = 34;      // crisp classic Roblox stud proportion inside 1x1 stud cell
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

          // 1. Soft outer cast shadow underneath bottom-right edge (sells outward height)
          ctx.save();
          roundRectPath(x + 2.5, y + 2.5, studW, studW, rad);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
          ctx.fill();
          ctx.restore();

          // 2. Dark bottom-right bevel base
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

          // 3. Raised flat-ish top cap inset inside bevel (subtle TL->BR sheen)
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
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      const draw = () => {
        ctx.fillStyle = hexStr;
        ctx.fillRect(0, 0, size, size);
        const mask = getStudMask();
        if (mask) {
          ctx.drawImage(mask, 0, 0);
        }
        tex.needsUpdate = true;
      };
      draw();
      // Procedural crisp convex studs draw immediately
      baseColorTexCache.set(hexStr, tex);
      return tex;
    }

    // Authentic classic Roblox SFOTH checkered stone fighting-deck floor tiles (8x8 studs per repeat = 4x4 stud tiles)
    let sfothTileTexCache = null;
    function getSFOTHTileTexture() {
      if (sfothTileTexCache) return sfothTileTexCache;
      const size = 512;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      const draw = () => {
        const half = size / 2;
        const colors = [
          ['#8b8783', '#625e5a'],
          ['#625e5a', '#8b8783']
        ];
        // Grout background
        ctx.fillStyle = '#3b3734';
        ctx.fillRect(0, 0, size, size);
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < 2; col++) {
            const x = col * half, y = r * half;
            const pad = 4;
            ctx.fillStyle = colors[r][col];
            ctx.fillRect(x + pad, y + pad, half - pad * 2, half - pad * 2);
            // Classic bevel highlight (top/left) & shade (bottom/right)
            ctx.fillStyle = 'rgba(255,255,255,0.14)';
            ctx.fillRect(x + pad, y + pad, half - pad * 2, 5);
            ctx.fillRect(x + pad, y + pad, 5, half - pad * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(x + pad, y + half - pad - 5, half - pad * 2, 5);
            ctx.fillRect(x + half - pad - 5, y + pad, 5, half - pad * 2);
          }
        }
        // Subtle weathered stone grain
        let seed = 1337;
        const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        for (let i = 0; i < 650; i++) {
          const gx = rand() * size, gy = rand() * size, gs = 1 + rand() * 3;
          ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(gx, gy, gs, gs);
        }
        // Overlay crisp 1:1 square Roblox studs (15951.png is 4x4 studs, so 2x2 across 8x8 tile)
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
      };
      draw();
      // Procedural crisp convex studs draw immediately
      sfothTileTexCache = tex;
      return tex;
    }

    function makeSpawnTexture() {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      const draw = () => {
        ctx.fillStyle = '#d1d5db';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, size-6, size-6);
        if (spawnDecalImg.complete && spawnDecalImg.naturalWidth > 0) {
          const pad = 14, w = size - pad*2;
          const tmp = document.createElement('canvas');
          tmp.width = w; tmp.height = w;
          const tctx = tmp.getContext('2d');
          tctx.drawImage(spawnDecalImg, 0, 0, w, w);
          const id = tctx.getImageData(0, 0, w, w), d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = (d[i]+d[i+1]+d[i+2])/3;
            d[i]=31; d[i+1]=41; d[i+2]=55; d[i+3]=lum>8?Math.min(255,Math.round((lum-8)*11)):0;
          }
          tctx.putImageData(id, 0, 0);
          ctx.drawImage(tmp, pad, pad);
        }
        tex.needsUpdate = true;
      };
      draw();
      if (!spawnDecalImg.complete) pendingSpawns.push(draw);
      return tex;
    }

