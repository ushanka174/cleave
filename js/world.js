// Three.js scene, lighting, shadows, SFOTH IV map builder, and dynamic arena mechanisms
    // ---------------- Scene, SFOTH Map & Entities ----------------
    let scene, camera, renderer;
    let platforms = [];
    let voidY = -260;
    const ladders = [];
    const wobblyPlates = [];
    const disappearingTiles = [];
    let sunRef = null;
    const SUN_OFFSET = new THREE.Vector3(58, 96, 44);
    let particles = [];
    let slashArcs = [];
    let playerRig = null;

    const LOOKS = [
      { name: 'Crimson', swatch: '#ef4444', head: 0xfcd5b5, torso: 0xdc2626, leftArm: 0xfcd5b5, rightArm: 0xfcd5b5, leftLeg: 0x1e293b, rightLeg: 0x1e293b },
      { name: 'Classic', swatch: '#3b82f6', head: 0xf5cd30, torso: 0x2563eb, leftArm: 0xf5cd30, rightArm: 0xf5cd30, leftLeg: 0x4d7c0f, rightLeg: 0x4d7c0f },
      { name: 'Emerald', swatch: '#10b981', head: 0xfcd5b5, torso: 0x059669, leftArm: 0xfcd5b5, rightArm: 0xfcd5b5, leftLeg: 0x1f2937, rightLeg: 0x1f2937 },
      { name: 'Gold',    swatch: '#f5cd30', head: 0xfde68a, torso: 0xd97706, leftArm: 0xfde68a, rightArm: 0xfde68a, leftLeg: 0x334155, rightLeg: 0x334155 },
      { name: 'Shadow',  swatch: '#475569', head: 0xd1d5db, torso: 0x111827, leftArm: 0xd1d5db, rightArm: 0xd1d5db, leftLeg: 0x374151, rightLeg: 0x374151 },
      { name: 'Frost',   swatch: '#38bdf8', head: 0xe2e8f0, torso: 0x0284c7, leftArm: 0xe2e8f0, rightArm: 0xe2e8f0, leftLeg: 0x1e3a8a, rightLeg: 0x1e3a8a }
    ];
    let lookIdx = 0;

    const ARENA_SPAWN = new THREE.Vector3(0, 0.0, -18);
    const player = {
      pos: ARENA_SPAWN.clone(),
      vel: new THREE.Vector3(),
      yaw: 0, targetYaw: 0, turnBank: 0,
      grounded: true, coyoteTimer: 0, jumpBuffer: 0,
      squash: 1, landDip: 0,
      emote: null, emoteTimer: 0,
      stepTimer: 0, walkPhase: 0, animTime: 0,
      hp: 100, maxHp: 100, lastHurtTime: -10,
      score: 0, kos: 0, streak: 0,
      // Sword state
      attackType: null, // 'slash' | 'lunge' | null
      lungeVelX: 0,
      lungeVelZ: 0,
      comboStep: 0,
      lastSlashTime: 0,
      swingVfxFired: false,
      sparkVfxFired: false,
      swordEquipped: true,
      climbing: false,
      climbPhase: 0,
      autoJumpMode: 'auto',
      attackTimer: 0,
      attackCooldown: 0,
      lastClickTime: 0,
      lastAttacker: null,
      hitFlash: 0,
      ladderCooldown: 0,
      lastHudHp: -1,
      flying: false,
      flySpeed: 56,
      flyPitch: 0,
      jumpPower: 50,
      invisible: false,
      frozen: false,
      godMode: false,
      walkSpeed: 16,
      sprinting: false,
      shiftLock: false,
      alive: true,
      voidReported: false,
      face: 'smile',
      blinkOffset: Math.random() * 4.2
    };

    const camState = { yaw: Math.PI, pitch: 0.34, dist: 16, targetDist: 16, collisionDist: 16, anchor: new THREE.Vector3(0, 3.6, -18), focus: new THREE.Vector3(0, 3.6, -18), lookAhead: new THREE.Vector3(0, 0, 0), trauma: 0, dragging: false, lastX: 0, lastY: 0 };
    const keys = {};
    const touch = { joyX: 0, joyY: 0, forceShow: false };

    const ambientProps = { flames: [], banners: [], lights: [], lanterns: [], glows: [], shafts: [], time: 0 };
    const powerups = [];
    const activeBuffs = { speedUntil: 0, jumpUntil: 0, ghostUntil: 0 };
    let planarReflector = null;
    let _reflFrame = 0;
    let _reflCam = null;
    let _gfxQuality = 'high';
    const occluders = [];
    const _cullFrustum = new THREE.Frustum();
    const _cullProjScreen = new THREE.Matrix4();
    const _cullSphere = new THREE.Sphere();
    const _cullPos = new THREE.Vector3();
    let _cullFrame = 0;
    window.__cullStats = { tested: 0, frustumCulled: 0, occluded: 0, visible: 0 };

    function buildSFOTHMap() {
      // Warm sunset lighting harmonized with the fiery crimson-gold skybox
      scene.add(new THREE.HemisphereLight(0xffb88c, 0x5c3622, 0.98));
      const sun = new THREE.DirectionalLight(0xffdfb0, 1.24);
      sun.position.copy(SUN_OFFSET);
      sun.castShadow = true;
      const _initCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      sun.shadow.mapSize.set(_initCoarse ? 1024 : 2048, _initCoarse ? 1024 : 2048);
      sun.shadow.camera.near = 10; sun.shadow.camera.far = 290;
      const sc = 78;
      sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc; sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
      sun.shadow.bias = -0.00045;
      sun.shadow.normalBias = _initCoarse ? 0.14 : 0.06;
      scene.add(sun);
      scene.add(sun.target);
      sunRef = sun;

      // Subtle cool rim fill from opposite horizon to carve architectural silhouettes
      const rimLight = new THREE.DirectionalLight(0x8899bb, 0.28);
      rimLight.position.set(-70, 38, -60);
      scene.add(rimLight);

      // --- TRUE ROBLOX-STYLE 6-SIDED CUBEMAP SKYBOX (zero circle/sphere distortion!) ---
      function buildRobloxSkyboxCube() {
        const size = 256;
        const sunDir = SUN_OFFSET.clone().normalize();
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
                if (h < 0.32) {
                  const t = h / 0.32;
                  r = lerp(255, 224, t);
                  g = lerp(176, 86, t);
                  b = lerp(74, 34, t);
                } else {
                  const t = (h - 0.32) / 0.68;
                  r = lerp(224, 52, t);
                  g = lerp(86, 18, t);
                  b = lerp(34, 24, t);
                }
              } else {
                const t = clamp01(-dy * 1.45);
                r = lerp(255, 118, t);
                g = lerp(176, 48, t);
                b = lerp(74, 28, t);
              }

              const horizon = Math.exp(-Math.abs(dy) * 7.5);
              r += horizon * 32;
              g += horizon * 24;
              b += horizon * 6;

              if (dy > 0.03) {
                const invY = 1.0 / (dy + 0.16);
                const cx = dx * invY * 0.95;
                const cz = dz * invY * 0.95;
                const cl = fbm(cx * 1.6 + 4.2, cz * 1.6 - 1.7);
                const clMask = clamp01((cl - 0.48) * 3.4) * clamp01((dy - 0.03) * 7.0);
                const sunAlign = Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z);
                const cr = lerp(164, 255, Math.pow(sunAlign, 1.5));
                const cg = lerp(74, 214, Math.pow(sunAlign, 1.8));
                const cb = lerp(66, 148, Math.pow(sunAlign, 2.0));
                r = lerp(r, cr, clMask * 0.72);
                g = lerp(g, cg, clMask * 0.72);
                b = lerp(b, cb, clMask * 0.72);
              }

              const sDot = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z;
              if (sDot > 0) {
                const halo = Math.pow(sDot, 16) * 0.55 + Math.pow(sDot, 128) * 0.75;
                r += halo * 255;
                g += halo * 195;
                b += halo * 110;
                if (sDot > 0.9965) {
                  const disc = clamp01((sDot - 0.9965) / 0.0018);
                  r = lerp(r, 255, disc);
                  g = lerp(g, 248, disc);
                  b = lerp(b, 218, disc);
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

      const skyCubeTex = buildRobloxSkyboxCube();
      scene.background = skyCubeTex;
      if (typeof THREE.PMREMGenerator !== 'undefined' && renderer) {
        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          pmrem.compileCubemapShader();
          const envRT = pmrem.fromCubemap(skyCubeTex);
          if (scene.environment && scene.environment.dispose) scene.environment.dispose();
          scene.environment = envRT.texture;
          pmrem.dispose();
        } catch (_) {}
      }

      // Build verified multi-tier Sky-Citadel arena structure
      // Preserves user's outward-popping 4x4 stud texture, all 6 safe server spawn points at Y=0,
      // and guarantees zero overhanging ladder lips + fair jump gaps at base WalkSpeed=16.
      const matCache = new Map();
      const tileTopMat = new THREE.MeshStandardMaterial({
        map: getSFOTHTileTexture(), roughness: 0.62, metalness: 0.05
      });

      const PAL = {
        stone:    '#6d6862',
        dark:     '#3f3b38',
        deck:     '#5b4032',
        crimson:  '#b83227',
        slate:    '#5a606a',
        sand:     '#d68f45',
        gold:     '#c79a3a',
        glass:    '#e8b26a',
        earth:    '#4d3527',
        trim:     '#8c8277',
        iron:     '#2b2826'
      };

      const blocks = [];
      const addBox = (cx, cy, cz, w, h, d, hex, alpha = 1, opts = {}) => {
        blocks.push({
          cx, cy, cz, w, h, d, hex, alpha,
          isDeck: Boolean(opts.isDeck),
          isDisappear: Boolean(opts.isDisappear),
          isWobbly: Boolean(opts.isWobbly),
          isLadderRung: Boolean(opts.isLadderRung),
          decorOnly: Boolean(opts.decorOnly)
        });
      };

      // Build a verified climbable ladder stack with twin framing side rails (always flush on outer face)
      const explicitLadders = [];
      const addLadder = (cx, cz, yStart, yEnd, axis = 'x') => {
        const step = 2.0;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let y = yStart + 0.6; y <= yEnd - 0.1; y += step) {
          const rw = axis === 'x' ? 4.4 : 0.85;
          const rd = axis === 'x' ? 0.85 : 4.4;
          addBox(cx, y, cz, rw, 0.55, rd, PAL.gold, 1, { isLadderRung: true });
          minX = Math.min(minX, cx - rw / 2); maxX = Math.max(maxX, cx + rw / 2);
          minY = Math.min(minY, y - 0.275); maxY = Math.max(maxY, y + 0.275);
          minZ = Math.min(minZ, cz - rd / 2); maxZ = Math.max(maxZ, cz + rd / 2);
        }
        // Top cap rung guaranteed flush at yEnd so climb step-off lines up perfectly with top deck
        const cw = axis === 'x' ? 4.4 : 0.85;
        const cd = axis === 'x' ? 0.85 : 4.4;
        addBox(cx, yEnd - 0.28, cz, cw, 0.56, cd, PAL.gold, 1, { isLadderRung: true });
        maxY = Math.max(maxY, yEnd);
        minY = Math.min(minY, yStart);
        // Decorative vertical side rails (non-colliding so climb capsule never snags on rail corners!)
        const railH = (yEnd - yStart) + 0.8;
        const railY = yStart + railH / 2 - 0.2;
        if (axis === 'x') {
          addBox(cx - 2.35, railY, cz, 0.42, railH, 0.52, PAL.iron, 1, { decorOnly: true });
          addBox(cx + 2.35, railY, cz, 0.42, railH, 0.52, PAL.iron, 1, { decorOnly: true });
        } else {
          addBox(cx, railY, cz - 2.35, 0.52, railH, 0.42, PAL.iron, 1, { decorOnly: true });
          addBox(cx, railY, cz + 2.35, 0.52, railH, 0.42, PAL.iron, 1, { decorOnly: true });
        }
        explicitLadders.push({ minX, maxX, minY, maxY, minZ, maxZ });
      };

      // Decorative non-colliding brazier with flickering flame & optional warm point light
      const brazierCoords = [];
      const addBrazier = (x, baseY, z, withLight = false, scale = 1) => {
        brazierCoords.push({ x, baseY, z, withLight, scale });
      };
      // Decorative waving citadel banner (non-colliding cloth pennant)
      const bannerCoords = [];
      const addBanner = (x, topY, z, rotY = 0, w = 3.2, h = 8.5, hex = '#b83227') => {
        bannerCoords.push({ x, topY, z, rotY, w, h, hex });
      };

      // =====================================================================
      // SUNSPIRE KEEP — Monumental Multi-Tier Roblox SFOTH Sky Citadel
      // All 6 server SPAWN_POINTS sit completely open & safe at exact Y = 0!
      // =====================================================================

      // Helper: crenellated parapet row
      const addCrenels = (cx, y, cz, count, spacing, alongX, w, h, d, col = PAL.trim) => {
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * spacing;
          addBox(alongX ? cx + off : cx, y, alongX ? cz : cz + off, w, h, d, col);
        }
      };

      // Helper: tapered floating island underside
      const addIslandBase = (cx, topY, cz, w, d) => {
        addBox(cx, topY - 4.0, cz, w * 0.80, 4.0, d * 0.80, PAL.dark);
        addBox(cx, topY - 8.0, cz, w * 0.56, 4.0, d * 0.56, PAL.earth);
        addBox(cx, topY - 12.5, cz, w * 0.30, 5.0, d * 0.30, PAL.dark);
      };

      // Helper: tall architectural column with pedestal & gold capital
      const addColumn = (x, baseY, z, height, width = 3.6, withBrazier = false, light = false) => {
        addBox(x, baseY + 0.9, z, width + 1.8, 1.8, width + 1.8, PAL.slate);
        addBox(x, baseY + 1.8 + height / 2, z, width, height, width, PAL.stone);
        addBox(x, baseY + 1.8 + height + 0.7, z, width + 2.0, 1.4, width + 2.0, PAL.gold);
        if (withBrazier) addBrazier(x, baseY + 1.8 + height + 1.4, z, light, 1.05);
      };

      // --- 1. CENTRAL DUEL COURT (Y = 0, 76x76 stepped plaza with corner obelisks & arches) ---
      addBox(0, -1.5, 0, 76, 3.0, 76, PAL.deck, 1, { isDeck: true });
      // Stepped beveled under-plaza plunging into the sunset mist
      addBox(0, -5.0, 0, 66, 4.0, 66, PAL.dark);
      addBox(0, -9.5, 0, 50, 5.0, 50, PAL.earth);
      addBox(0, -15.0, 0, 32, 6.0, 32, PAL.dark);
      addBox(0, -34.0, 0, 16, 32.0, 16, PAL.earth);

      // Corner bastion towers with layered roofs, gold spires & blazing braziers
      [[-32, -32], [32, -32], [-32, 32], [32, 32]].forEach(([bx, bz], i) => {
        addBox(bx, -16.0, bz, 10, 32, 10, PAL.stone);
        addBox(bx, 1.0, bz, 14, 2.0, 14, PAL.slate);
        addColumn(bx, 2.0, bz, 10.5, 4.2, true, i < 2);
        // Hanging corner crimson banners facing inward
        const ang = Math.atan2(-bx, -bz);
        addBanner(bx + Math.sin(ang) * 2.8, 10.8, bz + Math.cos(ang) * 2.8, ang, 3.0, 7.6, i % 2 === 0 ? PAL.crimson : PAL.gold);
      });

      // Low stepped parapets flanking the 4 wide open cardinal exits
      [-1, 1].forEach(s => {
        addBox(s * 36.8, 0.7, 20, 2.6, 1.4, 14, PAL.trim);
        addBox(s * 36.8, 0.7, -20, 2.6, 1.4, 14, PAL.trim);
        addBox(20, 0.7, s * 36.8, 14, 1.4, 2.6, PAL.trim);
        addBox(-20, 0.7, s * 36.8, 14, 1.4, 2.6, PAL.trim);
      });

      // --- 2. NORTH: THE GRAND SUNSPIRE CITADEL (Z = +38 .. +132, rises to Y = 16) ---
      // Vaulted stone bridge with twin gold-trimmed guard rails
      addBox(0, -1.0, 52, 22, 2.0, 28, PAL.stone);
      addBox(-10.2, 1.1, 52, 1.8, 2.2, 26, PAL.trim);
      addBox( 10.2, 1.1, 52, 1.8, 2.2, 26, PAL.trim);
      addCrenels(-10.2, 2.8, 52, 4, 7.2, false, 2.2, 1.4, 2.6, PAL.stone);
      addCrenels( 10.2, 2.8, 52, 4, 7.2, false, 2.2, 1.4, 2.6, PAL.stone);
      addBox(0, -5.5, 52, 16, 7.0, 10, PAL.dark, 1, { decorOnly: true });

      // Double terraced grand staircase up to the Sunspire Throne Deck (Y = 12)
      for (let i = 0; i < 4; i++) {
        addBox(0, 1.0 + i * 2.5, 68 + i * 5.2, 24 - i * 1.2, 2.2, 6.0, i % 2 === 0 ? PAL.stone : PAL.trim);
      }
      // Flanking triumphal staircase columns
      [-14, 14].forEach(sx => addColumn(sx, 0, 68, 16, 4.0, true, false));

      // Main Sunspire Citadel Throne Deck (Y = 12)
      addBox(0, 10.5, 106, 62, 3.0, 44, PAL.deck, 1, { isDeck: true });
      addIslandBase(0, 9.0, 106, 56, 38);
      // Side battlements along the throne deck
      addCrenels(-29, 13.0, 106, 5, 8.8, false, 2.6, 2.4, 4.0, PAL.stone);
      addCrenels( 29, 13.0, 106, 5, 8.8, false, 2.6, 2.4, 4.0, PAL.stone);

      // Monumental Twin Keep Towers + 2-Tier Triumphal Archway
      [-20, 20].forEach(tx => {
        addBox(tx, 25.0, 120, 11, 26, 11, PAL.stone);
        addBox(tx, 38.8, 120, 13.5, 1.8, 13.5, PAL.gold);
        addBox(tx, 41.0, 120, 10.0, 2.6, 10.0, PAL.crimson);
        addBox(tx, 43.2, 120, 6.5, 2.0, 6.5, PAL.gold);
        addBrazier(tx, 44.2, 120, true, 1.25);
        addBanner(tx, 34.0, 114.2, 0, 4.0, 11.0, PAL.crimson);
      });
      // Lower & upper arch lintels spanning the towers
      addBox(0, 31.0, 120, 30, 3.4, 6.4, PAL.stone);
      addBox(0, 34.0, 120, 28, 2.6, 5.2, PAL.crimson);
      addBox(0, 36.6, 120, 16, 2.4, 4.4, PAL.gold);
      addBanner(0, 32.6, 116.8, 0, 5.2, 12.5, PAL.gold);
      // Raised gold Throne Dais inside the Keep
      addBox(0, 12.8, 112, 18, 1.6, 12, PAL.slate);
      addBox(0, 14.3, 114, 10, 1.4, 6, PAL.gold);

      // --- 3. SOUTH: EMBER GATEHOUSE & CHASM CROSSING (Z = -38 .. -118, Y = 8) ---
      // Dramatic split crossing: narrow center duel beam + twin flanking stair-bridges
      addBox(0, -0.8, -53, 5.6, 1.6, 32, PAL.slate);
      [-18, 18].forEach(sx => {
        addBox(sx, -0.4, -44, 10, 1.8, 14, PAL.stone);
        addBox(sx, 2.0, -54, 10, 1.8, 12, PAL.trim);
        addBox(sx, 4.4, -64, 10, 1.8, 12, PAL.stone);
        addBox(sx, 6.8, -72, 10, 1.8, 8, PAL.trim);
      });
      // Fortified Gatehouse Deck (Y = 8.0) — hosts Ghost Blade pedestal at (0, 8.0, -90)
      addBox(0, 6.5, -94, 62, 3.0, 42, PAL.deck, 1, { isDeck: true });
      addIslandBase(0, 5.0, -94, 54, 36);
      addCrenels(-29, 9.0, -94, 4, 9.6, false, 2.6, 2.2, 4.2, PAL.stone);
      addCrenels( 29, 9.0, -94, 4, 9.6, false, 2.6, 2.2, 4.2, PAL.stone);
      // Twin Gatehouse Watchtowers + bridge banner
      [-18, 18].forEach(gx => {
        addBox(gx, 18.0, -108, 9.5, 20, 9.5, PAL.stone);
        addBox(gx, 28.8, -108, 11.8, 1.6, 11.8, PAL.gold);
        addBrazier(gx, 29.6, -108, false, 1.15);
      });
      addBox(0, 24.5, -108, 28, 3.2, 5.6, PAL.crimson);
      addBox(0, 27.0, -108, 14, 1.8, 4.2, PAL.gold);
      addBanner(0, 23.2, -104.8, Math.PI, 4.6, 9.8, PAL.gold);

      // --- 4. EAST: SKY COLOSSEUM & GRAVITY TERRACE (X = +38 .. +128, Y = 4) ---
      addBox(48, 0.2, 0, 22, 2.0, 16, PAL.stone);
      addBox(58, 2.2, 0, 10, 2.0, 16, PAL.trim);
      // Wide Colosseum Arena Deck (Y = 4.0) — hosts Gravity Coil pedestal at (84, 4.0, 0)
      addBox(86, 2.5, 0, 52, 3.0, 56, PAL.deck, 1, { isDeck: true });
      addIslandBase(86, 1.0, 0, 46, 50);
      // 8 towering classical stone columns encircling the Colosseum!
      [
        [106, -20], [106, -7], [106, 7], [106, 20],
        [72, -23], [92, -23], [72, 23], [92, 23]
      ].forEach(([cx, cz], idx) => {
        addColumn(cx, 4.0, cz, 15, 3.4, idx === 0 || idx === 3, false);
      });
      // Overhead gold Colosseum cornice beams
      addBox(106, 22.0, 0, 4.6, 2.4, 46, PAL.gold);
      addBox(82, 22.0, -23, 28, 2.4, 4.6, PAL.gold);
      addBox(82, 22.0,  23, 28, 2.4, 4.6, PAL.gold);

      // --- 5. WEST: OBSIDIAN FOUNDRY & DISAPPEARING GAUNTLET (X = -38 .. -128, Y = 4) ---
      // 4 staggered classic SFOTH disappearing crimson tiles + flanking wobbly gold plate
      for (let i = 0; i < 4; i++) {
        addBox(-42 - i * 6.4, 0.4 + i * 0.75, 0, 5.8, 1.6, 11, PAL.crimson, 0.92, { isDisappear: true });
      }
      addBox(-51, 1.6, -15, 11, 1.3, 11, PAL.gold, 1, { isWobbly: true });
      // Obsidian Foundry Deck (Y = 4.0) — hosts Speed Coil pedestal at (-84, 4.0, 0)
      addBox(-86, 2.5, 0, 52, 3.0, 56, PAL.deck, 1, { isDeck: true });
      addIslandBase(-86, 1.0, 0, 46, 50);
      // Twin dramatic dark iron smokestack pylons with blazing furnace tops
      [[-106, -16], [-106, 16]].forEach(([fx, fz]) => {
        addBox(fx, 13.0, fz, 7.5, 18, 7.5, PAL.dark);
        addBox(fx, 22.8, fz, 9.5, 1.8, 9.5, PAL.crimson);
        addBrazier(fx, 23.7, fz, false, 1.2);
      });
      addBox(-106, 17.5, 0, 4.2, 3.0, 26, PAL.iron);
      addBanner(-103.5, 16.0, 0, Math.PI / 2, 3.8, 8.8, PAL.crimson);

      // --- 6. FOUR CORNER SKY-ISLANDS & TRANSLUCENT GLASS SKYWALK LOOPS ---
      [
        { x:  68, y:  9, z:  68, s:  1 },
        { x: -68, y:  9, z:  68, s: -1 },
        { x:  68, y:  8, z: -68, s:  1 },
        { x: -68, y:  8, z: -68, s: -1 }
      ].forEach(is => {
        addBox(is.x, is.y - 1.2, is.z, 24, 2.4, 24, PAL.stone);
        addIslandBase(is.x, is.y - 2.4, is.z, 20, 20);
        addBox(is.x, is.y + 0.35, is.z, 7, 0.7, 7, PAL.gold, 1, { decorOnly: true });
        addColumn(is.x + is.s * 8, is.y, is.z + (is.z > 0 ? 8 : -8), 9, 2.8, true, false);
        // Clean translucent glass stepping bridge linking toward East/West wings
        addBox(is.x + (is.s * 6), (is.y + 4) * 0.5, is.z * 0.58, 10, 1.2, 16, PAL.glass, 0.60);
      });

      // --- 7. UNDER-COURT VAULT CATWALK (Y = -16, flanking route with flush ladders up to Y = 0) ---
      addBox(0, -17.0, 0, 14, 2.0, 88, PAL.dark, 1, { isDeck: true });
      addBox(0, -17.0, 0, 32, 2.0, 26, PAL.stone, 1, { isDeck: true });
      addLadder(0, 38.45, -16.0, 0.0, 'x');
      addLadder(0, -38.45, -16.0, 0.0, 'x');

      // --- 8. DISTANT FLOATING CITADEL MONOLITHS (framing the fiery Roblox skybox) ---
      [
        [-152, -14, -148, 18, 46, 18, PAL.dark],
        [ 156, -18, -142, 20, 50, 20, PAL.earth],
        [-164,   6,  124, 20, 58, 20, PAL.stone],
        [ 168,  10,  128, 20, 54, 20, PAL.dark],
        [   0, -28,  208, 34, 68, 20, PAL.dark],
        [   0, -26, -204, 32, 62, 20, PAL.earth]
      ].forEach(([x, y, z, w, h, d, col]) => addBox(x, y, z, w, h, d, col, 1, { decorOnly: true }));

      // Instantiate meshes & physics platforms from original block list
      // Golden rule: merge static opaque same-material blocks into single draw calls while keeping platforms[] AABBs intact.
      const staticMergeBuckets = new Map(); // bucketKey -> { mat, castShadow, receiveShadow, geos: [] }
      const mergeGeometriesSimple = (geos) => {
        let totalVerts = 0;
        let totalIdx = 0;
        for (let i = 0; i < geos.length; i++) {
          totalVerts += geos[i].attributes.position.count;
          totalIdx += geos[i].index ? geos[i].index.count : geos[i].attributes.position.count;
        }
        const pos = new Float32Array(totalVerts * 3);
        const norm = new Float32Array(totalVerts * 3);
        const uv = new Float32Array(totalVerts * 2);
        const useUint32 = totalVerts > 65535;
        const idx = useUint32 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
        let vOff = 0, iOff = 0;
        for (let i = 0; i < geos.length; i++) {
          const g = geos[i];
          const p = g.attributes.position.array;
          const n = g.attributes.normal.array;
          const u = g.attributes.uv.array;
          pos.set(p, vOff * 3);
          norm.set(n, vOff * 3);
          uv.set(u, vOff * 2);
          if (g.index) {
            const gi = g.index.array;
            for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
            iOff += gi.length;
          } else {
            const c = g.attributes.position.count;
            for (let k = 0; k < c; k++) idx[iOff + k] = vOff + k;
            iOff += c;
          }
          vOff += g.attributes.position.count;
          g.dispose();
        }
        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
        merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        merged.setIndex(new THREE.BufferAttribute(idx, 1));
        merged.computeBoundingSphere();
        return merged;
      };

      blocks.forEach(b => {
        const { cx, cy, cz, w, h, d, hex, alpha, isDeck, isDisappear, isWobbly, decorOnly } = b;
        if (w < 0.05 || h < 0.05 || d < 0.05) return;
        const key = `${hex}_${alpha}`;
        let mat = matCache.get(key);
        if (!mat) {
          const isTrans = alpha < 0.95;
          const isGold = hex === PAL.gold;
          // Golden rule: reserve expensive MeshPhysicalMaterial (clearcoat) for hero glass/gold only
          if (isTrans || isGold) {
            mat = new THREE.MeshPhysicalMaterial({
              map: getBaseStudTexture(hex),
              roughness: isTrans ? 0.14 : 0.24,
              metalness: isGold ? 0.72 : 0.16,
              clearcoat: isTrans ? 0.92 : 0.68,
              clearcoatRoughness: isTrans ? 0.08 : 0.14,
              reflectivity: isTrans ? 0.9 : 0.7,
              transparent: isTrans,
              opacity: isTrans ? alpha : 1
            });
          } else {
            const isSmooth = hex === '#d6d3d1' || hex === '#1f1d1b' || hex === PAL.crimson;
            mat = new THREE.MeshStandardMaterial({
              map: getBaseStudTexture(hex),
              roughness: isSmooth ? 0.38 : 0.58,
              metalness: isSmooth ? 0.14 : 0.06,
              transparent: false,
              opacity: 1
            });
          }
          matCache.set(key, mat);
        }
        const geo = new THREE.BoxGeometry(w, h, d);
        const uv = geo.attributes.uv;
        const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let f = 0; f < 6; f++) {
          const [su, sv] = dims[f];
          const repeat = (isDeck && f === 2) ? 8 : 4;
          for (let v = 0; v < 4; v++) {
            const idx = f * 4 + v;
            uv.setXY(idx, uv.getX(idx) * (su / repeat), uv.getY(idx) * (sv / repeat));
          }
        }
        uv.needsUpdate = true;

        const isTiny = Math.max(w, h, d) < 2.2;
        const castShadow = (alpha > 0.9 && !decorOnly && !isTiny);
        const receiveShadow = !decorOnly;
        const canMerge = !isDeck && !isDisappear && !isWobbly && alpha >= 0.95;

        if (canMerge) {
          geo.translate(cx, cy, cz);
          const bKey = `${key}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
          let bucket = staticMergeBuckets.get(bKey);
          if (!bucket) {
            bucket = { mat, castShadow, receiveShadow, geos: [] };
            staticMergeBuckets.set(bKey, bucket);
          }
          bucket.geos.push(geo);
        } else {
          const tileMat = isDisappear ? new THREE.MeshStandardMaterial({
            map: getBaseStudTexture(hex), roughness: 0.58, metalness: 0.06, transparent: true, opacity: 1
          }) : null;
          const blockMats = isDeck ? [mat, mat, tileTopMat, mat, mat, mat] : (tileMat || mat);
          const mesh = new THREE.Mesh(geo, blockMats);
          mesh.position.set(cx, cy, cz);
          mesh.receiveShadow = receiveShadow;
          mesh.castShadow = castShadow;
          if (!isDisappear && !isWobbly) {
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
          }
          scene.add(mesh);

          if (!decorOnly) {
            const plat = {
              x: cx, y: cy, z: cz, w, h, d,
              minX: cx - w/2, maxX: cx + w/2,
              minY: cy - h/2, maxY: cy + h/2,
              minZ: cz - d/2, maxZ: cz + d/2,
              active: true,
              isDisappearTile: isDisappear,
              isWobblyPlate: isWobbly,
              tiltX: 0,
              tiltZ: 0
            };
            platforms.push(plat);
            if (alpha > 0.95 && !isDisappear && !isWobbly && (w >= 12 || h >= 12 || d >= 12) && Math.min(w, h, d) >= 2.0) {
              const pad = 1.05;
              occluders.push({
                minX: plat.minX + pad, maxX: plat.maxX - pad,
                minY: plat.minY + Math.min(0.6, h * 0.15), maxY: plat.maxY - Math.min(0.6, h * 0.15),
                minZ: plat.minZ + pad, maxZ: plat.maxZ - pad
              });
            }
            if (isDisappear) {
              const seedPhase = Math.abs(Math.sin(cx * 0.73 + cz * 0.41));
              disappearingTiles.push({
                mesh, mat: tileMat, plat,
                timer: seedPhase * 12.0,
                seedOffset: seedPhase * 12.0,
                solidDur: 8.5 + seedPhase * 3.5,
                warnDur: 1.8,
                goneDur: 3.0
              });
            } else if (isWobbly) {
              wobblyPlates.push({
                mesh, plat,
                baseY: cy,
                baseMaxY: cy + h / 2,
                baseMinY: cy - h / 2,
                tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, dip: 0, velDip: 0
              });
            }
          }
          return;
        }

        if (decorOnly) return;

        const plat = {
          x: cx, y: cy, z: cz, w, h, d,
          minX: cx - w/2, maxX: cx + w/2,
          minY: cy - h/2, maxY: cy + h/2,
          minZ: cz - d/2, maxZ: cz + d/2,
          active: true,
          isDisappearTile: false,
          isWobblyPlate: false,
          tiltX: 0,
          tiltZ: 0
        };
        platforms.push(plat);
        // Register large solid opaque structures as conservative software occluders
        if (alpha > 0.95 && (w >= 12 || h >= 12 || d >= 12) && Math.min(w, h, d) >= 2.0) {
          const pad = 1.05; // shrink slightly so edges never falsely pop
          occluders.push({
            minX: plat.minX + pad, maxX: plat.maxX - pad,
            minY: plat.minY + Math.min(0.6, h * 0.15), maxY: plat.maxY - Math.min(0.6, h * 0.15),
            minZ: plat.minZ + pad, maxZ: plat.maxZ - pad
          });
        }
      });

      // Emit batched static geometry meshes (massive draw-call reduction)
      staticMergeBuckets.forEach(bucket => {
        if (!bucket.geos.length) return;
        const mergedGeo = mergeGeometriesSimple(bucket.geos);
        const mesh = new THREE.Mesh(mergedGeo, bucket.mat);
        mesh.castShadow = bucket.castShadow;
        mesh.receiveShadow = bucket.receiveShadow;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        scene.add(mesh);
      });

      // Shared radial additive emissive bloom texture generator (zero extra CDN deps)
      const makeBloomTex = (stops) => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
        stops.forEach(([pos, color]) => grad.addColorStop(pos, color));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
      };
      const fireBloomTex = makeBloomTex([
        [0.0, 'rgba(255, 244, 214, 1.0)'],
        [0.24, 'rgba(255, 168, 56, 0.78)'],
        [0.58, 'rgba(255, 92, 18, 0.25)'],
        [1.0, 'rgba(180, 32, 0, 0.0)']
      ]);
      const goldBloomTex = makeBloomTex([
        [0.0, 'rgba(255, 250, 224, 1.0)'],
        [0.3, 'rgba(253, 224, 71, 0.65)'],
        [0.65, 'rgba(245, 158, 11, 0.20)'],
        [1.0, 'rgba(180, 83, 9, 0.0)']
      ]);

      // Instantiate glowing citadel braziers with HDR-style additive emissive bloom halos
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.72, metalness: 0.45 });
      const emberMat = new THREE.MeshBasicMaterial({
        color: 0xffe4a0, transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xff6b1a, transparent: true, opacity: 0.88,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const bowlGeo = new THREE.CylinderGeometry(1.15, 0.72, 1.0, 8);
      const footGeo = new THREE.CylinderGeometry(0.42, 0.68, 0.7, 6);
      const flameGeo = new THREE.ConeGeometry(0.78, 2.25, 7);
      const coreGeo = new THREE.ConeGeometry(0.44, 1.4, 6);
      brazierCoords.forEach((b, i) => {
        const g = new THREE.Group();
        g.position.set(b.x, b.baseY, b.z);
        g.scale.setScalar(b.scale);
        const foot = new THREE.Mesh(footGeo, ironMat);
        foot.position.y = 0.35;
        const bowl = new THREE.Mesh(bowlGeo, ironMat);
        bowl.position.y = 1.05;
        const outer = new THREE.Mesh(flameGeo, flameMat);
        outer.position.y = 2.25;
        const core = new THREE.Mesh(coreGeo, emberMat);
        core.position.y = 1.92;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: fireBloomTex, color: 0xff9b3a, transparent: true, opacity: 0.64,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        halo.position.y = 2.15;
        halo.scale.set(5.6, 6.2, 1);
        g.add(foot, bowl, outer, core, halo);
        scene.add(g);
        ambientProps.flames.push({ group: g, outer, core, halo, phase: i * 1.37, baseScale: 5.6, radius: 7.0, culled: false });
        if (b.withLight) {
          const pl = new THREE.PointLight(0xff8c3a, 1.35, 34, 1.7);
          pl.position.set(b.x, b.baseY + 2.8 * b.scale, b.z);
          scene.add(pl);
          ambientProps.lights.push({ light: pl, phase: i * 1.73, base: 1.35 });
        }
      });

      // --- EASTER EGG PROPS (Environmental Storytelling) ---
      // Easter Egg #2 pieces: Two oversized carved Chess Kings on Floating Chessboard Island (254, 20, -18)
      const buildChessKing = (x, y, z, colorHex, crownHex) => {
        const kg = new THREE.Group();
        kg.position.set(x, y, z);
        const mat = new THREE.MeshPhysicalMaterial({ color: colorHex, roughness: 0.26, metalness: 0.28, clearcoat: 0.72, clearcoatRoughness: 0.14 });
        const crownMat = new THREE.MeshStandardMaterial({ color: crownHex, roughness: 0.22, metalness: 0.78 });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.9, 12), mat);
        base.position.y = 0.45;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 3.6, 12), mat);
        body.position.y = 2.6;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.22, 8, 16), crownMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 4.4;
        const head = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.88, 1.3, 12), mat);
        head.position.y = 5.1;
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.4, 0.32), crownMat);
        crossV.position.y = 6.3;
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.3, 0.32), crownMat);
        crossH.position.y = 6.5;
        kg.add(base, body, collar, head, crossV, crossH);
        scene.add(kg);
      };
      buildChessKing(248, 20.24, -22, 0xe7e5e4, 0xd4a43a);
      buildChessKing(260, 20.24, -14, 0x262626, 0xf59e0b);

      // Easter Egg #3: Crowned Mini-King Statue atop Ashen Watchtower (-201, 42, 0)
      {
        const mg = new THREE.Group();
        mg.position.set(-201, 42, 0);
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7, metalness: 0.1 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.82 });
        const ped = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 3.2), stoneMat);
        ped.position.y = 0.7;
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.1), stoneMat);
        torso.position.y = 2.6;
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), stoneMat);
        head.position.y = 4.4;
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.55, 6), goldMat);
        crown.position.y = 5.25;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.5), new THREE.MeshBasicMaterial({ color: 0xfef08a, toneMapped: false }));
        blade.position.set(1.25, 3.4, 0.4);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: goldBloomTex, color: 0xfde047, transparent: true, opacity: 0.58,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        halo.position.set(1.25, 4.1, 0.4);
        halo.scale.set(4.5, 4.5, 1);
        mg.add(ped, torso, head, crown, blade, halo);
        scene.add(mg);
        ambientProps.glows.push({ sprite: halo, phase: 0.4, base: 4.5 });
      }

      // Easter Egg #4: Floating Rising Sky-Lanterns above Ember Isles Shrine (130, 26..48, 172)
      const lanternGeo = new THREE.CylinderGeometry(0.55, 0.42, 1.05, 8);
      const lanternMat = new THREE.MeshBasicMaterial({
        color: 0xffd166, transparent: true, opacity: 0.94,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      for (let i = 0; i < 8; i++) {
        const lg = new THREE.Group();
        const lx = 114 + (i % 4) * 10 + (Math.random() - 0.5) * 3;
        const lz = 158 + Math.floor(i / 4) * 24 + (Math.random() - 0.5) * 4;
        const ly = 26 + Math.random() * 14;
        lg.position.set(lx, ly, lz);
        const mesh = new THREE.Mesh(lanternGeo, lanternMat);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: goldBloomTex, color: 0xffb703, transparent: true, opacity: 0.55,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        halo.scale.set(3.8, 3.8, 1);
        lg.add(mesh, halo);
        scene.add(lg);
        ambientProps.lanterns.push({ group: lg, baseY: 26, maxY: 50, speed: 1.4 + (i % 3) * 0.55, phase: i * 1.1 });
      }

      // Easter Egg #5: Giant Embedded Greatsword Monument on Cloud Sanctuary (-130, 22, 172)
      {
        const sg = new THREE.Group();
        sg.position.set(-130, 22, 172);
        const steelMat = new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, roughness: 0.18, metalness: 0.88, clearcoat: 0.75, clearcoatRoughness: 0.12 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a43a, roughness: 0.3, metalness: 0.82 });
        const gripMat = new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.85, metalness: 0.08 });
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 2.2, 7), ironMat);
        plinth.position.y = 1.1;
        const sword = new THREE.Group();
        sword.position.set(0, 1.8, 0);
        sword.rotation.z = 0.22;
        sword.rotation.x = -0.14;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16.5, 0.55), steelMat);
        blade.position.y = 8.2;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.15, 1.35), goldMat);
        guard.position.y = 16.4;
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.2, 8), gripMat);
        grip.position.y = 19.0;
        const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), goldMat);
        pommel.position.y = 21.4;
        const runeGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: goldBloomTex, color: 0xfde047, transparent: true, opacity: 0.65,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        runeGlow.position.y = 16.4;
        runeGlow.scale.set(9.5, 9.5, 1);
        sword.add(blade, guard, grip, pommel, runeGlow);
        sg.add(plinth, sword);
        scene.add(sg);
        ambientProps.glows.push({ sprite: runeGlow, phase: 2.1, base: 9.5 });
      }

      // Easter Egg #6: Fallen Knight's Camp behind South Gatehouse (0, 10, -201)
      {
        const cg = new THREE.Group();
        cg.position.set(0, 10, -201);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), ironMat);
        rock.position.set(-2.2, 1.2, -1.0);
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5, metalness: 0.4 }));
        shield.rotation.set(0.35, 0.4, 0.1);
        shield.position.set(-1.1, 1.3, 0.4);
        const lanternPost = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), ironMat);
        lanternPost.position.set(2.4, 1.9, 0.2);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.75), emberMat);
        lamp.position.set(2.4, 3.6, 0.2);
        const lampHalo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: fireBloomTex, color: 0xffb347, transparent: true, opacity: 0.62,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        lampHalo.position.set(2.4, 3.6, 0.2);
        lampHalo.scale.set(4.8, 4.8, 1);
        cg.add(rock, shield, lanternPost, lamp, lampHalo);
        scene.add(cg);
        ambientProps.glows.push({ sprite: lampHalo, phase: 1.5, base: 4.8 });
      }

      // Easter Egg #7: Secret Under-Deck Campfire Shrine (0, -22, 0)
      {
        const cf = new THREE.Group();
        cf.position.set(0, -22, 0);
        const logMat = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.92, metalness: 0.05 });
        for (let i = 0; i < 3; i++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 3.4, 6), logMat);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = (i * Math.PI) / 3;
          log.position.y = 0.25;
          cf.add(log);
        }
        const stoneRingMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.88 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.7), stoneRingMat);
          st.position.set(Math.cos(a) * 2.2, 0.27, Math.sin(a) * 2.2);
          st.rotation.y = -a;
          cf.add(st);
        }
        const outer = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 7), flameMat);
        outer.position.y = 1.8;
        const core = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.0, 6), emberMat);
        core.position.y = 1.3;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: fireBloomTex, color: 0xff8c3a, transparent: true, opacity: 0.72,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        halo.position.y = 1.8;
        halo.scale.set(8.2, 8.2, 1);
        const pl = new THREE.PointLight(0xff8c3a, 1.8, 36, 1.5);
        pl.position.set(0, 2.6, 0);
        cf.add(outer, core, halo, pl);
        scene.add(cf);
        ambientProps.flames.push({ group: cf, outer, core, halo, phase: 4.2, baseScale: 8.2, radius: 9.5, culled: false });
        ambientProps.lights.push({ light: pl, phase: 3.1, base: 1.8 });
      }

      // Instantiate animated waving citadel banners
      const bannerPoleMat = new THREE.MeshStandardMaterial({ color: 0xc79a3a, roughness: 0.35, metalness: 0.6 });
      bannerCoords.forEach((bn, i) => {
        const pivot = new THREE.Group();
        pivot.position.set(bn.x, bn.topY, bn.z);
        pivot.rotation.y = bn.rotY;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(bn.w + 0.8, 0.35, 0.35), bannerPoleMat);
        pivot.add(bar);
        const clothGeo = new THREE.PlaneGeometry(bn.w, bn.h, 1, 5);
        clothGeo.translate(0, -bn.h / 2, 0);
        const clothMat = new THREE.MeshStandardMaterial({
          color: bn.hex, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide
        });
        const cloth = new THREE.Mesh(clothGeo, clothMat);
        pivot.add(cloth);
        scene.add(pivot);
        ambientProps.banners.push({ pivot, cloth, phase: i * 0.91 });
      });


      // --- ARENA POWER-UP PEDESTALS (draws fights across expanded outer islands) ---
      const pickupDefs = [
        { type: 'speed', label: 'Speed Coil', color: 0x38bdf8, x: -84, y: 4.0, z: 0, respawn: 24, dur: 10 },
        { type: 'jump',  label: 'Gravity Coil', color: 0x22d3ee, x: 84,  y: 4.0, z: 0, respawn: 24, dur: 12 },
        { type: 'ghost', label: 'Ghost Blade',  color: 0xa855f7, x: 0,   y: 8.0, z: -90, respawn: 30, dur: 8 }
      ];
      pickupDefs.forEach((pd, i) => {
        const g = new THREE.Group();
        g.position.set(pd.x, pd.y, pd.z);
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(2.1, 2.5, 0.7, 12),
          new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.5, metalness: 0.4 })
        );
        base.position.y = 0.35;
        g.add(base);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.0, 0.14, 8, 24),
          new THREE.MeshBasicMaterial({ color: pd.color })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.74;
        g.add(ring);
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({ color: pd.color, emissive: pd.color, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.3 })
        );
        orb.position.y = 2.6;
        g.add(orb);
        scene.add(g);
        powerups.push({ ...pd, group: g, orb, ring, active: true, respawnAt: 0, phase: i * 2.1 });
      });

      // --- PLANAR REFLECTION (Central Courtyard polished stone Fresnel mirror) ---
      try {
        const reflRT = new THREE.WebGLRenderTarget(256, 256, {
          minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false
        });
        const reflMat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            tRefl: { value: reflRT.texture },
            uTextureMatrix: { value: new THREE.Matrix4() },
            uStrength: { value: 0.30 },
            uTint: { value: new THREE.Color(0xffe0b8) }
          },
          vertexShader: `
            uniform mat4 uTextureMatrix;
            varying vec4 vProjUv;
            varying vec3 vWorldPos;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              vProjUv = uTextureMatrix * wp;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform sampler2D tRefl;
            uniform float uStrength;
            uniform vec3 uTint;
            varying vec4 vProjUv;
            varying vec3 vWorldPos;
            varying vec2 vUv;
            void main() {
              // Fade cleanly to zero near the outer edge of the polished duel ring
              vec2 c = vUv * 2.0 - 1.0;
              float edge = 1.0 - smoothstep(0.62, 0.98, max(abs(c.x), abs(c.y)));
              if (edge <= 0.005) discard;
              vec3 viewDir = normalize(cameraPosition - vWorldPos);
              float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.4);
              vec2 uv = vProjUv.xy / max(vProjUv.w, 0.0001);
              // Subtle stone micro-ripple distortion
              uv += vec2(sin(vWorldPos.x * 1.1) * 0.0018, cos(vWorldPos.z * 1.1) * 0.0018);
              vec3 reflCol = texture2D(tRefl, clamp(uv, 0.002, 0.998)).rgb * uTint;
              float alpha = edge * (0.10 + fresnel * 0.85) * uStrength;
              gl_FragColor = vec4(reflCol, alpha);
            }
          `
        });
        const reflGeo = new THREE.PlaneGeometry(54, 54);
        const reflMesh = new THREE.Mesh(reflGeo, reflMat);
        reflMesh.rotation.x = -Math.PI / 2;
        reflMesh.position.set(0, 0.04, 0);
        reflMesh.renderOrder = 2;
        scene.add(reflMesh);
        _reflCam = new THREE.PerspectiveCamera();
        planarReflector = {
          mesh: reflMesh, rt: reflRT, mat: reflMat,
          planeY: 0.04, texMatrix: reflMat.uniforms.uTextureMatrix.value
        };
      } catch (_) {}

      // --- VOLUMETRIC LIGHT SHAFTS (God Rays, GPU-cheap additive Fresnel cones) ---
      const makeVolShaft = (x, y, z, topR, botR, height, colorHex, opacity, rotX, rotZ, phase) => {
        const geo = new THREE.CylinderGeometry(topR, botR, height, 18, 1, true);
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color(colorHex) },
            uOpacity: { value: opacity },
            uTime: { value: 0 }
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vNormalView;
            varying vec3 vViewPos;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vViewPos = -mvPos.xyz;
              vNormalView = normalize(normalMatrix * normal);
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uOpacity;
            uniform float uTime;
            varying vec2 vUv;
            varying vec3 vNormalView;
            varying vec3 vViewPos;
            void main() {
              float edge = abs(dot(normalize(vNormalView), normalize(vViewPos)));
              edge = pow(edge, 1.85);
              float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
              float shimmer = 0.88 + 0.12 * sin(vUv.y * 10.0 - uTime * 0.9);
              float a = edge * vert * uOpacity * shimmer;
              gl_FragColor = vec4(uColor, a);
            }
          `
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.rotation.set(rotX, 0, rotZ);
        mesh.frustumCulled = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.renderOrder = 3;
        scene.add(mesh);
        ambientProps.shafts.push({ mesh, mat, baseOpacity: opacity, phase, radius: Math.max(botR, height * 0.55), culled: false });
      };
      // Sun god-rays angled from SUN_OFFSET (58, 96, 44) across hero landmarks
      makeVolShaft(12, 34, 8, 9, 26, 76, 0xffd08a, 0.085, -0.34, 0.42, 0.0);
      makeVolShaft(14, 38, 178, 8, 22, 74, 0xffc878, 0.075, -0.34, 0.42, 1.3);
      makeVolShaft(196, 36, 0, 5, 16, 62, 0xffe09c, 0.085, -0.26, 0.32, 2.4);
      // Landmark vertical sanctuary beams (reinforce sightlines & map navigation!)
      makeVolShaft(-130, 44, 172, 2.5, 9.5, 52, 0xfde68a, 0.10, 0, 0, 3.1);
      makeVolShaft(130, 46, 172, 3.0, 11.0, 54, 0xffb74d, 0.085, 0, 0, 4.0);
      makeVolShaft(0, -10, 0, 1.8, 7.5, 24, 0xff9f45, 0.11, 0, 0, 5.2);

      // SpawnLocation pad right on the main central courtyard
      const spawnMat = [
        new THREE.MeshStandardMaterial({ color: 0x9ca3af }),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af }),
        new THREE.MeshStandardMaterial({ map: makeSpawnTexture(), roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af }),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af }),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af })
      ];
      const spMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 8), spawnMat);
      spMesh.position.set(0, 0.1, -18);
      spMesh.receiveShadow = true;
      scene.add(spMesh);

      // Register explicitly constructed verified ladders (no accidental decorative false positives!)
      explicitLadders.forEach(l => ladders.push(l));

      // Set void kill plane dynamically (match server's -260 cap so client never teleports before server)
      let lowestY = Infinity;
      for (let i = 0; i < platforms.length; i++) {
        if (platforms[i].minY < lowestY) lowestY = platforms[i].minY;
      }
      if (isFinite(lowestY)) voidY = Math.max(-260, lowestY - 20);
    }

    function updateMapAmbience(dt) {
      ambientProps.time += dt;
      const t = ambientProps.time;
      for (let i = 0; i < ambientProps.flames.length; i++) {
        const f = ambientProps.flames[i];
        if (f.culled) continue;
        const flick = 0.88 + Math.sin(t * 11.5 + f.phase) * 0.14 + Math.cos(t * 19.3 + f.phase * 2) * 0.08;
        f.outer.scale.set(0.95 + (flick - 0.88) * 0.4, flick, 0.95 + (flick - 0.88) * 0.4);
        f.core.scale.set(1, 0.9 + Math.sin(t * 15.2 + f.phase) * 0.16, 1);
        if (f.halo) {
          const s = (f.baseScale || 5.6) * (0.92 + Math.sin(t * 10.2 + f.phase) * 0.11 + Math.cos(t * 17.5 + f.phase) * 0.05);
          f.halo.scale.set(s, s * 1.1, 1);
          f.halo.material.opacity = 0.56 + Math.sin(t * 13.4 + f.phase) * 0.14;
        }
      }
      for (let i = 0; i < ambientProps.glows.length; i++) {
        const g = ambientProps.glows[i];
        const pulse = 0.9 + Math.sin(t * 2.6 + g.phase) * 0.12;
        g.sprite.scale.set(g.base * pulse, g.base * pulse, 1);
        g.sprite.material.opacity = 0.5 + Math.sin(t * 3.1 + g.phase) * 0.14;
      }
      for (let i = 0; i < ambientProps.lanterns.length; i++) {
        const ln = ambientProps.lanterns[i];
        let y = ln.group.position.y + ln.speed * dt;
        if (y > ln.maxY) y = ln.baseY;
        ln.group.position.y = y;
        ln.group.position.x += Math.sin(t * 1.2 + ln.phase) * 0.25 * dt;
      }
      for (let i = 0; i < ambientProps.lights.length; i++) {
        const l = ambientProps.lights[i];
        if (l.culled) { l.light.intensity = 0; continue; }
        l.light.intensity = l.base * (0.9 + Math.sin(t * 9.8 + l.phase) * 0.12 + Math.cos(t * 16.4 + l.phase) * 0.06);
      }
      for (let i = 0; i < ambientProps.banners.length; i++) {
        const b = ambientProps.banners[i];
        if (b.culled) continue;
        b.pivot.rotation.x = 0.08 + Math.sin(t * 2.8 + b.phase) * 0.08;
        b.cloth.rotation.x = Math.sin(t * 4.4 + b.phase) * 0.05;
      }
      for (let i = 0; i < ambientProps.shafts.length; i++) {
        const sh = ambientProps.shafts[i];
        if (sh.culled) continue;
        sh.mat.uniforms.uTime.value = t + sh.phase;
        sh.mat.uniforms.uOpacity.value = sh.baseOpacity * (0.9 + Math.sin(t * 0.7 + sh.phase) * 0.1);
      }
    }


    // Fast slab test: returns true if segment from cam -> target is strictly blocked by any large opaque occluder
    function _isSegmentOccluded(cx, cy, cz, tx, ty, tz) {
      const dx = tx - cx, dy = ty - cy, dz = tz - cz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 30) return false;
      const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 0;
      const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 0;
      const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 0;
      for (let i = 0; i < occluders.length; i++) {
        const b = occluders[i];
        if (cx > b.minX && cx < b.maxX && cy > b.minY && cy < b.maxY && cz > b.minZ && cz < b.maxZ) continue;
        let tmin = 0.02, tmax = 0.96;
        if (invX) {
          let t1 = (b.minX - cx) * invX, t2 = (b.maxX - cx) * invX;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        } else if (cx < b.minX || cx > b.maxX) continue;
        if (invY) {
          let t1 = (b.minY - cy) * invY, t2 = (b.maxY - cy) * invY;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        } else if (cy < b.minY || cy > b.maxY) continue;
        if (invZ) {
          let t1 = (b.minZ - cz) * invZ, t2 = (b.maxZ - cz) * invZ;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        } else if (cz < b.minZ || cz > b.maxZ) continue;
        return true;
      }
      return false;
    }

    function updateSceneCulling() {
      if (!camera) return;
      camera.updateMatrixWorld();
      _cullProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _cullFrustum.setFromProjectionMatrix(_cullProjScreen);

      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      const runOcc = (++_cullFrame % 4 === 0);
      let tested = 0, frustumCulled = 0, occluded = 0, visible = 0;

      const testObj = (item, obj, radius, allowOcc, topOffY) => {
        if (!obj) return;
        tested++;
        obj.getWorldPosition(_cullPos);
        _cullSphere.set(_cullPos, radius);
        const inFrustum = _cullFrustum.intersectsSphere(_cullSphere);
        if (!inFrustum) {
          obj.visible = false;
          item.culled = true;
          item._occ = false;
          frustumCulled++;
          return;
        }
        if (allowOcc && runOcc) {
          const hitCenter = _isSegmentOccluded(cx, cy, cz, _cullPos.x, _cullPos.y, _cullPos.z);
          const hitTop = hitCenter ? _isSegmentOccluded(cx, cy, cz, _cullPos.x, _cullPos.y + topOffY, _cullPos.z) : false;
          item._occ = hitCenter && hitTop;
        }
        const isOcc = Boolean(allowOcc && item._occ);
        obj.visible = !isOcc;
        item.culled = isOcc;
        if (isOcc) occluded++;
        else visible++;
      };

      for (let i = 0; i < ambientProps.flames.length; i++) {
        const f = ambientProps.flames[i];
        testObj(f, f.group, f.radius || 7.0, true, 3.2);
      }
      for (let i = 0; i < ambientProps.banners.length; i++) {
        const b = ambientProps.banners[i];
        testObj(b, b.pivot, 11.0, true, 2.0);
      }
      for (let i = 0; i < ambientProps.lanterns.length; i++) {
        const ln = ambientProps.lanterns[i];
        testObj(ln, ln.group, 4.5, true, 1.5);
      }
      for (let i = 0; i < ambientProps.glows.length; i++) {
        const g = ambientProps.glows[i];
        testObj(g, g.sprite, Math.max(4.0, g.base || 5.0), true, 2.0);
      }
      for (let i = 0; i < ambientProps.shafts.length; i++) {
        const sh = ambientProps.shafts[i];
        testObj(sh, sh.mesh, sh.radius || 32.0, false, 0);
      }
      for (let i = 0; i < ambientProps.lights.length; i++) {
        const l = ambientProps.lights[i];
        tested++;
        l.light.getWorldPosition(_cullPos);
        _cullSphere.set(_cullPos, (l.light.distance || 34) + 2);
        const inFrustum = _cullFrustum.intersectsSphere(_cullSphere);
        l.culled = !inFrustum;
        if (!inFrustum) {
          l.light.intensity = 0; // KEEP visible=true so Three.js NEVER recompiles shaders!
          frustumCulled++;
        } else {
          visible++;
        }
      }

      window.__cullStats.tested = tested;
      window.__cullStats.frustumCulled = frustumCulled;
      window.__cullStats.occluded = occluded;
      window.__cullStats.visible = visible;
    }

    const _reflLookDir = new THREE.Vector3();
    const _reflTarget = new THREE.Vector3();
    function setWorldQuality(q) {
      _gfxQuality = (q === 'fast' || q === 'balanced' || q === 'high') ? q : 'balanced';
      if (planarReflector && planarReflector.mesh) {
        planarReflector.mesh.visible = (_gfxQuality !== 'fast');
      }
      if (sunRef && sunRef.shadow) {
        const targetSize = _gfxQuality === 'high' ? 2048 : 1024;
        sunRef.shadow.bias = -0.00045;
        sunRef.shadow.normalBias = _gfxQuality === 'high' ? 0.06 : 0.14;
        if (sunRef.shadow.mapSize.x !== targetSize || sunRef.shadow.mapSize.y !== targetSize) {
          sunRef.shadow.mapSize.set(targetSize, targetSize);
          if (sunRef.shadow.map) {
            sunRef.shadow.map.dispose();
            sunRef.shadow.map = null;
          }
        }
      }
    }

    function updatePlanarReflections() {
      if (!planarReflector || !_reflCam || !renderer || !camera) return;
      if (_gfxQuality === 'fast') {
        planarReflector.mesh.visible = false;
        return;
      }
      _reflFrame++;
      // Throttle double-scene render aggressively for smooth FPS
      const stride = _gfxQuality === 'balanced' ? 4 : 3;
      if (_reflFrame % stride !== 0) return;
      // Skip rendering when player/camera is far from courtyard or beneath the floor
      if (camera.position.y < planarReflector.planeY + 0.15) return;
      const distSq = camera.position.x * camera.position.x + camera.position.z * camera.position.z;
      if (distSq > 165 * 165) return;

      const planeY = planarReflector.planeY;
      _reflCam.fov = camera.fov;
      _reflCam.aspect = camera.aspect;
      _reflCam.near = camera.near;
      _reflCam.far = camera.far;
      _reflCam.position.set(camera.position.x, 2 * planeY - camera.position.y, camera.position.z);

      camera.getWorldDirection(_reflLookDir);
      _reflTarget.copy(camera.position).add(_reflLookDir);
      _reflTarget.y = 2 * planeY - _reflTarget.y;
      _reflCam.up.set(0, 1, 0);
      _reflCam.lookAt(_reflTarget);
      _reflCam.updateMatrixWorld();
      _reflCam.updateProjectionMatrix();

      const tm = planarReflector.texMatrix;
      tm.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0
      );
      tm.multiply(_reflCam.projectionMatrix);
      tm.multiply(_reflCam.matrixWorldInverse);

      const prevTarget = renderer.getRenderTarget();
      const prevShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      planarReflector.mesh.visible = false;
      renderer.setRenderTarget(planarReflector.rt);
      renderer.render(scene, _reflCam);
      planarReflector.mesh.visible = true;
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadow;
    }

    function updateSFOTHMechanisms(dt) {
      updateMapAmbience(dt);
      // Animate & collect arena power-up pedestals
      const _pNow = performance.now() * 0.001;
      for (let i = 0; i < powerups.length; i++) {
        const pu = powerups[i];
        if (!pu.active) {
          if (_pNow >= pu.respawnAt) {
            pu.active = true;
            pu.orb.visible = true;
            pu.ring.visible = true;
          }
          continue;
        }
        pu.orb.rotation.y += dt * 2.1;
        pu.orb.position.y = 2.6 + Math.sin(_pNow * 2.6 + pu.phase) * 0.42;
        if (typeof player !== 'undefined' && player.alive && !window.inStartMenu) {
          const dx = player.pos.x - pu.x;
          const dy = player.pos.y - pu.y;
          const dz = player.pos.z - pu.z;
          if (dx * dx + dz * dz < 11.5 && Math.abs(dy) < 5.5) {
            pu.active = false;
            pu.respawnAt = _pNow + pu.respawn;
            pu.orb.visible = false;
            pu.ring.visible = false;
            if (pu.type === 'speed') activeBuffs.speedUntil = _pNow + pu.dur;
            else if (pu.type === 'jump') activeBuffs.jumpUntil = _pNow + pu.dur;
            else if (pu.type === 'ghost') activeBuffs.ghostUntil = _pNow + pu.dur;
            if (typeof spawnParticles === 'function') {
              spawnParticles(new THREE.Vector3(pu.x, pu.y + 2.4, pu.z), pu.color, 18, 12);
            }
            if (typeof AudioFX !== 'undefined' && AudioFX.playClick) AudioFX.playClick();
            if (typeof showToast === 'function') showToast(`${pu.label} (${pu.dur}s)!`);
          }
        }
      }
      // Apply active pickup buffs cleanly
      if (typeof player !== 'undefined' && !player.flying) {
        const baseWalk = (typeof NetClient !== 'undefined' && NetClient.connected && player.walkSpeed > 28) ? player.walkSpeed : 16;
        player.buffSpeedMult = _pNow < activeBuffs.speedUntil ? 1.55 : 1.0;
        player.buffJumpMult = _pNow < activeBuffs.jumpUntil ? 1.38 : 1.0;
        if (typeof playerRig !== 'undefined' && playerRig && playerRig.root) {
          const isGhost = _pNow < activeBuffs.ghostUntil;
          if (Boolean(player._wasGhostBuff) !== isGhost) {
            player._wasGhostBuff = isGhost;
            playerRig.root.traverse(obj => {
              if (!obj.isMesh || !obj.material || obj.material.isShaderMaterial) return;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach(mat => {
                if (!mat || mat.isShaderMaterial) return;
                if (mat.userData._origTrans === undefined) {
                  mat.userData._origTrans = Boolean(mat.transparent);
                  mat.userData._origOpacity = mat.opacity !== undefined ? mat.opacity : 1.0;
                }
                if (isGhost) {
                  mat.transparent = true;
                  mat.opacity = Math.min(mat.userData._origOpacity, 0.32);
                } else {
                  mat.transparent = mat.userData._origTrans;
                  mat.opacity = mat.userData._origOpacity;
                }
                mat.needsUpdate = true;
              });
            });
          }
        }
      }
      const isOnline = (typeof NetClient !== 'undefined' && NetClient.connected);
      const arenaSec = isOnline ? NetClient.getArenaTimeSec() : 0;

      // Classic SFOTH Disappearing Tiles: solid -> flicker warning -> vanish (non-collidable) -> respawn
      for (let i = 0; i < disappearingTiles.length; i++) {
        const tile = disappearingTiles[i];
        const cycle = tile.solidDur + tile.warnDur + tile.goneDur;
        if (isOnline) {
          tile.timer = arenaSec + tile.seedOffset; // keep local timer aligned to prevent snap on disconnect
        } else {
          tile.timer += dt;
        }
        const t = ((tile.timer % cycle) + cycle) % cycle;
        if (t < tile.solidDur) {
          tile.plat.active = true;
          tile.mesh.visible = true;
          tile.mat.opacity = 1;
        } else if (t < tile.solidDur + tile.warnDur) {
          const wt = t - tile.solidDur;
          tile.plat.active = true;
          tile.mesh.visible = true;
          tile.mat.opacity = 0.42 + 0.50 * (Math.sin(wt * 6.5) * 0.5 + 0.5);
        } else {
          tile.plat.active = false;
          tile.mesh.visible = false;
        }
      }

      // Classic SFOTH Wobbly Plates: spring-tilt under local + remote player weight
      const kSpring = 42, damping = 6.2;
      for (let i = 0; i < wobblyPlates.length; i++) {
        const wp = wobblyPlates[i];
        const p = wp.plat;
        let sumX = 0, sumZ = 0, weightCount = 0;

        const addOccupant = (ent) => {
          if (!ent || ent.alive === false || !ent.grounded) return;
          if (ent.pos.x < p.minX - 0.3 || ent.pos.x > p.maxX + 0.3 ||
              ent.pos.z < p.minZ - 0.3 || ent.pos.z > p.maxZ + 0.3) return;
          const surfY = p.maxY + (ent.pos.x - p.x) * Math.sin(wp.tiltZ) - (ent.pos.z - p.z) * Math.sin(wp.tiltX);
          if (Math.abs(ent.pos.y - surfY) < 1.25) {
            sumX += THREE.MathUtils.clamp((ent.pos.x - p.x) / (p.w / 2), -1, 1);
            sumZ += THREE.MathUtils.clamp((ent.pos.z - p.z) / (p.d / 2), -1, 1);
            weightCount++;
          }
        };

        addOccupant(player);
        if (typeof NetClient !== 'undefined' && NetClient.remotes) {
          for (const r of NetClient.remotes.values()) addOccupant(r);
        }

        let targetX = 0, targetZ = 0, targetDip = 0;
        if (weightCount > 0) {
          const ox = THREE.MathUtils.clamp(sumX / weightCount, -1, 1);
          const oz = THREE.MathUtils.clamp(sumZ / weightCount, -1, 1);
          targetZ = -ox * 0.24;
          targetX = oz * 0.24;
          targetDip = -0.32 * Math.min(2, 1 + (weightCount - 1) * 0.35);
        }

        wp.velX += ((targetX - wp.tiltX) * kSpring - wp.velX * damping) * dt;
        wp.velZ += ((targetZ - wp.tiltZ) * kSpring - wp.velZ * damping) * dt;
        wp.velDip += ((targetDip - wp.dip) * 55 - wp.velDip * 7.5) * dt;

        wp.tiltX += wp.velX * dt;
        wp.tiltZ += wp.velZ * dt;
        wp.dip += wp.velDip * dt;

        p.maxY = wp.baseMaxY + wp.dip;
        p.minY = wp.baseMinY + wp.dip;
        p.tiltX = wp.tiltX;
        p.tiltZ = wp.tiltZ;
        wp.mesh.rotation.set(wp.tiltX, 0, wp.tiltZ);
        wp.mesh.position.y = wp.baseY + wp.dip;
      }
    }

