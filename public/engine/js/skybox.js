// True Roblox-style 6-sided seamless CubeTexture skybox (infinite distance, zero sphere distortion)
(function () {
  'use strict';

  function buildRobloxSkyboxCube(sunOffset) {
    const size = 256;
    const sunDir = sunOffset.clone().normalize();
    const faces = [];

    const hash2 = (x, y) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const noise2 = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y) => {
      let v = 0, amp = 0.5;
      for (let i = 0; i < 4; i++) {
        v += amp * noise2(x, y);
        x *= 2.04; y *= 2.04; amp *= 0.5;
      }
      return v;
    };

    // Standard Three.js CubeTexture face orientation basis
    const faceDirs = [
      (u, v) => [ 1, -v, -u], // +X (right)
      (u, v) => [-1, -v,  u], // -X (left)
      (u, v) => [ u,  1,  v], // +Y (top)
      (u, v) => [ u, -1, -v], // -Y (bottom)
      (u, v) => [ u, -v,  1], // +Z (front)
      (u, v) => [-u, -v, -1]  // -Z (back)
    ];

    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp01 = (x) => x < 0 ? 0 : (x > 1 ? 1 : x);

    for (let f = 0; f < 6; f++) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const dirFn = faceDirs[f];

      for (let py = 0; py < size; py++) {
        const v = ((py + 0.5) / size) * 2 - 1;
        for (let px = 0; px < size; px++) {
          const u = ((px + 0.5) / size) * 2 - 1;
          const raw = dirFn(u, v);
          const len = Math.sqrt(raw[0] * raw[0] + raw[1] * raw[1] + raw[2] * raw[2]);
          const dx = raw[0] / len, dy = raw[1] / len, dz = raw[2] / len;

          let r, g, b;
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

          const horizon = Math.exp(-Math.abs(dy) * 7.5);
          r += horizon * 18;
          g += horizon * 16;
          b += horizon * 12;

          if (dy > 0.04) {
            const invY = 1.0 / (dy + 0.18);
            const cx = dx * invY * 0.9;
            const cz = dz * invY * 0.9;
            const cl = fbm(cx * 1.5 + 4.2, cz * 1.5 - 1.7);
            const clMask = clamp01((cl - 0.49) * 3.6) * clamp01((dy - 0.04) * 6.5);
            const shade = clamp01(0.75 + 0.25 * Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z));
            const cr = 248 * shade + 7;
            const cg = 251 * shade + 4;
            const cb = 255;
            r = lerp(r, cr, clMask * 0.85);
            g = lerp(g, cg, clMask * 0.85);
            b = lerp(b, cb, clMask * 0.85);
          }

          const sDot = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z;
          if (sDot > 0) {
            const halo = Math.pow(sDot, 20) * 0.30 + Math.pow(sDot, 160) * 0.55;
            r += halo * 255;
            g += halo * 250;
            b += halo * 232;
            if (sDot > 0.9968) {
              const disc = clamp01((sDot - 0.9968) / 0.0018);
              r = lerp(r, 255, disc);
              g = lerp(g, 253, disc);
              b = lerp(b, 240, disc);
            }
          }

          const idx = (py * size + px) * 4;
          data[idx]     = Math.min(255, Math.max(0, r));
          data[idx + 1] = Math.min(255, Math.max(0, g));
          data[idx + 2] = Math.min(255, Math.max(0, b));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      faces.push(c);
    }

    const cubeTex = new THREE.CubeTexture(faces);
    cubeTex.encoding = THREE.sRGBEncoding;
    cubeTex.needsUpdate = true;
    return cubeTex;
  }

  window.applyRobloxSkybox = function (scene, renderer, sunOffset) {
    const cubeTex = buildRobloxSkyboxCube(sunOffset);
    scene.background = cubeTex;
    if (typeof THREE.PMREMGenerator !== 'undefined' && renderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileCubemapShader();
        const envRT = pmrem.fromCubemap(cubeTex);
        if (scene.environment && scene.environment.dispose) scene.environment.dispose();
        scene.environment = envRT.texture;
        pmrem.dispose();
      } catch (_) {}
    }
    return cubeTex;
  };
})();
