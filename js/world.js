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

      // Load Nano Banana 3 fiery heights skybox with seamless horizontal wrap crossfade
      // + instant matching gradient fallback while the image streams in
      function makeFallbackSkyTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 256;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0.00, '#3a110e');
        g.addColorStop(0.28, '#8a2517');
        g.addColorStop(0.46, '#d95826');
        g.addColorStop(0.50, '#ffb84d');
        g.addColorStop(0.56, '#f6d899');
        g.addColorStop(1.00, '#fff3b8');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 256);
        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        return tex;
      }

      const skyMat = new THREE.MeshBasicMaterial({
        map: makeFallbackSkyTexture(),
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      });
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(520, 48, 32), skyMat));

      const skyImg = new Image();
      skyImg.crossOrigin = 'anonymous';
      skyImg.onload = () => {
        try {
          const w = skyImg.naturalWidth || 1024;
          const h = skyImg.naturalHeight || 512;
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          // Shift by half width and softly crossfade center seam so the 360° wrap is completely invisible
          const half = Math.floor(w / 2);
          ctx.drawImage(skyImg, half, 0, w - half, h, 0, 0, w - half, h);
          ctx.drawImage(skyImg, 0, 0, half, h, w - half, 0, half, h);

          const blendW = Math.max(24, Math.floor(w * 0.08));
          const patch = document.createElement('canvas');
          patch.width = blendW; patch.height = h;
          const pctx = patch.getContext('2d');
          // Pull original seamless center slice to mask the joined left/right edge smoothly
          const origCenterX = Math.floor(w / 2) - Math.floor(blendW / 2);
          pctx.drawImage(skyImg, origCenterX, 0, blendW, h, 0, 0, blendW, h);
          pctx.globalCompositeOperation = 'destination-in';
          const mask = pctx.createLinearGradient(0, 0, blendW, 0);
          mask.addColorStop(0.0, 'rgba(0,0,0,0)');
          mask.addColorStop(0.5, 'rgba(0,0,0,1)');
          mask.addColorStop(1.0, 'rgba(0,0,0,0)');
          pctx.fillStyle = mask;
          pctx.fillRect(0, 0, blendW, h);

          ctx.drawImage(patch, half - Math.floor(blendW / 2), 0);

          const tex = new THREE.CanvasTexture(c);
          tex.encoding = THREE.sRGBEncoding;
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.needsUpdate = true;
          if (skyMat.map) skyMat.map.dispose();
          skyMat.map = tex;
          skyMat.needsUpdate = true;
          if (typeof THREE.PMREMGenerator !== 'undefined' && renderer) {
            try {
              const pmrem = new THREE.PMREMGenerator(renderer);
              pmrem.compileEquirectangularShader();
              const envRT = pmrem.fromEquirectangular(tex);
              if (scene.environment && scene.environment.dispose) scene.environment.dispose();
              scene.environment = envRT.texture;
              pmrem.dispose();
            } catch (_) {}
          }
        } catch (_) {
          const tex = new THREE.CanvasTexture(skyImg);
          tex.encoding = THREE.sRGBEncoding;
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.needsUpdate = true;
          skyMat.map = tex;
          skyMat.needsUpdate = true;
        }
      };
      skyImg.src = 'src/assets/images/fiery_heights_skybox_1798502602291.jpg';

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

      // --- 1. CENTRAL DUEL COURTYARD (Y = 0, spacious 76x76 deck) ---
      addBox(0, -1.5, 0, 76, 3.0, 76, PAL.deck, 1, { isDeck: true });
      addBox(0, -5.0, 0, 62, 4.0, 62, PAL.dark);
      addBox(0, -10.0, 0, 44, 6.0, 44, PAL.earth);
      addBox(0, -34.0, 0, 18, 42.0, 18, PAL.dark);
      // Courtyard corner bastions + glowing braziers (clear sightlines around center spawn!)
      [[-28, -28], [28, -28], [-28, 28], [28, 28]].forEach(([px, pz], idx) => {
        addBox(px, -22, pz, 8, 38, 8, PAL.stone);
        addBox(px * 1.15, 0.8, pz * 1.15, 11, 1.6, 11, PAL.slate);
        addBox(px * 1.18, 4.4, pz * 1.18, 4.0, 5.6, 4.0, PAL.stone);
        addBox(px * 1.18, 7.8, pz * 1.18, 4.8, 1.2, 4.8, PAL.crimson);
        addBrazier(px * 1.18, 8.4, pz * 1.18, idx < 2, 1.05);
      });
      // Perimeter low curb trims leaving wide open duel edges on all 4 cardinal sides
      [-1, 1].forEach(s => {
        addBox(s * 36.6, 0.65, 22, 2.8, 1.3, 14, PAL.trim);
        addBox(s * 36.6, 0.65, -22, 2.8, 1.3, 14, PAL.trim);
        addBox(22, 0.65, s * 36.6, 14, 1.3, 2.8, PAL.trim);
        addBox(-22, 0.65, s * 36.6, 14, 1.3, 2.8, PAL.trim);
      });
      // Decorative arch ribs under courtyard edges
      [-1, 1].forEach(s => {
        addBox(s * 24, -4.5, 34, 4, 5, 4, PAL.stone, 1, { decorOnly: true });
        addBox(s * 24, -4.5, -34, 4, 5, 4, PAL.stone, 1, { decorOnly: true });
      });

      // --- 2. NORTH SKY-GAUNTLET: Disappearing Tile Bridge + Northern Keep (Z = +38 .. +196) ---
      addBox(0, -1.0, 44.5, 24, 2.0, 13, PAL.stone);        // Z = 38..51 (flush with courtyard!)
      addBox(-22, -1.0, 46, 12, 2.0, 16, PAL.slate);        // Z = 38..54
      addBox(22, -1.0, 46, 12, 2.0, 16, PAL.slate);
      // 3-column × 5-row Disappearing Tile Checkerboard (Z = 62..138, every gap exactly 3.0 studs!)
      for (let row = 0; row < 5; row++) {
        const tz = 62 + row * 19;
        for (let col = -1; col <= 1; col++) {
          const tx = col * 19;
          const colHex = ((row + col + 2) % 2 === 0) ? PAL.crimson : PAL.slate;
          addBox(tx, -0.6, tz, 16, 1.2, 16, colHex, 1, { isDisappear: true });
        }
      }
      // Grand Northern Keep Platform (Z = 148..196 -> 2.0-stud gap from last disappearing tile!)
      addBox(0, -1.5, 172, 68, 3.0, 48, PAL.deck, 1, { isDeck: true });
      addBox(0, -6.0, 172, 54, 6.0, 36, PAL.dark);
      addBox(0, -25.0, 172, 14, 34.0, 14, PAL.earth);
      // Twin Northern Watchtowers (top decks at Y=34.0, SOUTH face at Z=177.0 COMPLETELY FLUSH — zero overhang!)
      [-24, 24].forEach(tx => {
        addBox(tx, 16.0, 184, 14, 32, 14, PAL.stone);        // Y = 0..32, Z = 177..191
        addBox(tx, 33.0, 184, 16, 2.0, 14, PAL.slate);       // Y = 32..34, Z = 177..191 (flush at 177!)
        // Open fighting deck crenellations along OUTER north & side edges only (no center wall!)
        addBox(tx, 35.1, 190.2, 16, 2.2, 1.6, PAL.crimson);
        addBox(tx + (tx < 0 ? -7.2 : 7.2), 35.1, 184, 1.6, 2.2, 12.4, PAL.trim);
        addBrazier(tx, 34.0, 189.2, false, 1.0);
        // Hanging banner on the front upper wall beside ladder (clear of climb shaft!)
        addBanner(tx + (tx < 0 ? -5.0 : 5.0), 29.0, 176.6, Math.PI, 2.8, 9.0, PAL.crimson);
        // Verified zero-overhang ladder on South face (Z=176.45, Y=0.0..34.0)
        addLadder(tx, 176.45, 0.0, 34.0, 'x');
      });
      // Elevated North Rampart Bridge flush between Watchtowers (Y=32..34, Z=179..189)
      addBox(0, 33.0, 184, 34, 2.0, 10, PAL.stone);
      // High Sunset Arch Crown (generous headroom Y=34..43.5 = 9.5 studs!)
      [-14, 14].forEach(ax => addBox(ax, 39.5, 184, 3.2, 11, 4.0, PAL.gold));
      addBox(0, 45.2, 184, 33, 2.8, 5.2, PAL.crimson);
      addBox(0, 47.2, 184, 14, 1.6, 4.0, PAL.gold);
      addBanner(0, 44.0, 181.2, Math.PI, 3.8, 6.2, PAL.gold);

      // --- 3. SOUTH WOBBLY CANYON & SOUTHERN SPIRE (Z = -38 .. -144) ---
      // Center Wobbly Plate chain (gaps: 3.0, 5.0, 5.0 — super crisp at WalkSpeed 16!)
      addBox(0, -0.6, -50, 18, 1.2, 18, PAL.sand, 1, { isWobbly: true });
      addBox(0, -0.6, -73, 18, 1.2, 18, PAL.sand, 1, { isWobbly: true });
      // Safe flanking stone bridges (Z = -39..-85 -> gaps 1.0 & 2.0!)
      addBox(-24, -0.8, -62, 14, 1.6, 46, PAL.slate);
      addBox(24, -0.8, -62, 14, 1.6, 46, PAL.slate);
      // Southern Overlook Terrace (Z = -87..-129, top=0)
      addBox(0, -1.5, -108, 60, 3.0, 42, PAL.deck, 1, { isDeck: true });
      addBox(0, -6.5, -108, 44, 7.0, 30, PAL.dark);
      // Small outer southern duel ledges (flush with terrace edges ±30)
      addBox(-36, -0.5, -108, 14, 2.0, 14, PAL.crimson);
      addBox(36, -0.5, -108, 14, 2.0, 14, PAL.crimson);
      addBrazier(-36, 0.5, -113, false, 0.85);
      addBrazier(36, 0.5, -113, false, 0.85);
      // Stepped Southern Shrine Dais (top=3.0, X=-14..14, Z=-108..-128)
      addBox(0, 1.5, -118, 28, 3.0, 20, PAL.stone);
      // Tall Southern Spire (EAST face at X=7.0 COMPLETELY FLUSH & clear of North skybeam!)
      addBox(0, 17.5, -124, 14, 29, 14, PAL.stone);          // Y=3..32, X=-7..7, Z=-131..-117
      addBox(0, 33.0, -124, 14, 2.0, 14, PAL.slate);         // Y=32..34, flush on all 4 sides!
      addBox(0, 35.1, -130.2, 14, 2.2, 1.6, PAL.gold);       // back parapet only
      addBrazier(-5.2, 34.0, -129.5, true, 0.9);
      addBrazier(5.2, 34.0, -129.5, false, 0.9);
      addBanner(0, 28.0, -131.3, Math.PI, 3.4, 9.5, PAL.crimson);
      // Verified zero-overhang ladder on East face (X=7.55, Z=-124, Y=3.0..34.0 right off the dais!)
      addLadder(7.55, -124, 3.0, 34.0, 'z');

      // --- 4. EAST HIGH CITADEL WING & STAIRCASE (X = +38 .. +134) ---
      // Smooth wide ascending grand staircase from Courtyard (X=38, Y=0) to East Deck (X=84, Y=16)
      for (let i = 0; i < 5; i++) {
        addBox(44 + i * 9, 1.6 + i * 3.2 - 1.5, 0, 10.0, 3.0, 16, i % 2 === 0 ? PAL.stone : PAL.trim);
      }
      // Subtle low stair flank stone borders (decorOnly so nothing catches feet)
      addBox(62, 7.6, -8.5, 48, 2.0, 1.0, PAL.gold, 1, { decorOnly: true });
      addBox(62, 7.6, 8.5, 48, 2.0, 1.0, PAL.gold, 1, { decorOnly: true });
      // Eastern Battlement Deck (X = 84..132, Z = -31..31, top=16)
      addBox(108, 14.5, 0, 48, 3.0, 62, PAL.deck, 1, { isDeck: true });
      addBox(108, 7.0, 0, 36, 12.0, 46, PAL.dark);
      addBox(108, -18.0, 0, 12, 38.0, 12, PAL.earth);
      // Tall Crimson Battlement Columns + Glowing Braziers
      [[-18, -24], [-18, 24], [18, -24], [18, 24]].forEach(([dx, dz], i) => {
        addBox(108 + dx, 23.5, dz, 5.2, 15.0, 5.2, PAL.crimson);
        addBox(108 + dx, 31.6, dz, 6.6, 1.2, 6.6, PAL.gold);
        addBrazier(108 + dx, 32.2, dz, i === 0, 1.0);
      });
      // East Tower (SOUTH face at Z=7.0 COMPLETELY FLUSH & clear of West skybeam!)
      addBox(120, 24.0, 0, 14, 16, 14, PAL.slate);           // X=113..127, Z=-7..7, Y=16..32
      addBox(120, 33.0, 0, 16, 2.0, 14, PAL.stone);          // Y=32..34, flush at Z=7!
      addBox(127.2, 35.1, 0, 1.6, 2.2, 14, PAL.crimson);     // back parapet only
      addBanner(128.3, 30.0, 0, Math.PI / 2, 3.6, 10.0, PAL.crimson);
      // Verified zero-overhang ladder on South face (X=120, Z=7.55, Y=16.0..34.0 right off East Deck!)
      addLadder(120, 7.55, 16.0, 34.0, 'x');
      // Verified Flanking East Wobbly-Plate Route (0 -> 4 -> 8 -> 12 -> 16, gaps <= 2.0 studs!)
      [-30, 30].forEach(rz => {
        addBox(45, 3.0, rz, 14, 2.0, 14, PAL.stone);                        // X=38..52 (0 gap!), top=4.0
        addBox(61, 7.4, rz, 14, 1.2, 14, PAL.sand, 1, { isWobbly: true });  // X=54..68 (2.0 gap!), top=8.0
        addBox(77, 11.0, rz, 14, 2.0, 14, PAL.stone);                       // X=70..84 (2.0 gap!), top=12.0
      });

      // --- 5. WEST GLASS SKYWALK & FLOATING ARCHIPELAGO (X = -38 .. -128) ---
      addBox(-58, 0.2, 0, 42, 1.2, 12, PAL.glass, 0.56);                    // X=-79..-37, top=0.8
      // Underside structural arch braces & subtle glass edge trims
      addBox(-58, 1.0, 6.1, 40, 0.65, 0.85, PAL.gold, 1, { decorOnly: true });
      addBox(-58, 1.0, -6.1, 40, 0.65, 0.85, PAL.gold, 1, { decorOnly: true });
      [-48, -68].forEach(bx => addBox(bx, -2.2, 0, 2.4, 3.6, 10, PAL.iron, 1, { decorOnly: true }));
      // Floating Western Courtyard (X=-122..-78, Z=-22..22, top=4.0)
      addBox(-100, 2.5, 0, 44, 3.0, 44, PAL.deck, 1, { isDeck: true });
      addBox(-100, -4.0, 0, 30, 10.0, 30, PAL.dark);
      // Verified Western Ascending Monolith Islands (all <= 4.0Δy, <= 2.0 gap!)
      addBox(-78, 6.2, 26, 14, 2.0, 14, PAL.stone);          // overlaps courtyard, top=7.2
      addBox(-98, 9.6, 36, 18, 2.4, 18, PAL.slate);          // gap <= 1.0, top=10.8
      addBox(-114, 13.0, 24, 14, 2.0, 14, PAL.stone);        // gap <= 1.0, top=14.0
      addBox(-78, 6.2, -26, 14, 2.0, 14, PAL.stone);         // overlaps courtyard, top=7.2
      addBox(-100, 10.2, -34, 20, 2.4, 18, PAL.crimson);     // gap <= 1.0, top=11.4
      addBrazier(-100, 11.4, -40, true, 0.9);
      addBrazier(-98, 10.8, 42, false, 0.9);
      // West Peak Tower (SOUTH face at Z=7.0 COMPLETELY FLUSH & clear of East skybeam!)
      addBox(-116, 18.0, 0, 14, 28, 14, PAL.stone);          // X=-123..-109, Z=-7..7, Y=4..32
      addBox(-116, 33.0, 0, 16, 2.0, 14, PAL.slate);         // Y=32..34, flush at Z=7!
      addBox(-123.2, 35.1, 0, 1.6, 2.2, 14, PAL.gold);       // back parapet only
      addBanner(-124.3, 30.0, 0, -Math.PI / 2, 3.6, 10.0, PAL.gold);
      // Verified zero-overhang ladder on South face (X=-116, Z=7.55, Y=4.0..34.0 right off West Courtyard!)
      addLadder(-116, 7.55, 4.0, 34.0, 'x');

      // --- 6. HIGH SKY-BRIDGES CROSSING THE ENTIRE ARENA FLUSH AT TOP Y = 34.0 ---
      // East-West daring narrow duel beam linking West Tower (-109) <-> East Tower (+113)
      addBox(2, 33.2, 0, 224, 1.6, 8, PAL.stone);            // X=-110..+114, top=34.0
      // Central Sky Ring Platform right above the courtyard (top=34.0)
      addBox(0, 33.0, 0, 24, 2.0, 24, PAL.crimson);
      addBox(0, 34.15, 0, 10, 0.3, 10, PAL.gold, 1, { decorOnly: true });
      [[-10, -10], [10, -10], [-10, 10], [10, 10]].forEach(([bx, bz]) => addBrazier(bx, 34.0, bz, false, 0.72));
      // North-South beam linking North Rampart (Z=179) <-> Center Sky Ring <-> Southern Spire (Z=-117) flush!
      addBox(0, 33.2, 95.5, 8, 1.6, 169, PAL.slate);         // Z=11..180, top=34.0
      addBox(0, 33.2, -64.5, 8, 1.6, 107, PAL.slate);        // Z=-118..-11, top=34.0

      // --- 7. EXPANDED MULTI-LOOP ARENA ZONES (3+ routes, clear landmarks, fair jumps) ---
      // 7A. FAR EAST: SKY COLOSSEUM / SUNSPIRE TERRACE (X = 166..226, Z = -30..30, top = 12)
      // Broad stepped arch bridge descending from East Deck (X=132, Y=16 -> X=166, Y=12)
      addBox(140, 14.5, 0, 18, 2.0, 16, PAL.stone);           // X=131..149, top=15.5
      addBox(157, 12.6, 0, 18, 2.0, 16, PAL.trim);            // X=148..166, top=13.6
      // Flanking stepping-stone skywalk links (N/S loops around the bridge)
      [-28, 28].forEach(rz => {
        addBox(140, 13.5, rz, 12, 2.0, 10, PAL.slate);
        addBox(156, 11.5, rz, 12, 1.4, 10, PAL.sand, 1, { isWobbly: true });
      });
      // Main Colosseum Deck (top = 12.0)
      addBox(196, 10.5, 0, 60, 3.0, 60, PAL.deck, 1, { isDeck: true });
      addBox(196, 4.0, 0, 44, 10.0, 44, PAL.dark);
      addBox(196, -18.0, 0, 16, 36.0, 16, PAL.earth);
      // Colonnade of 8 rim pillars with emissive braziers
      [
        [170, -24], [170, 24], [222, -24], [222, 24],
        [196, -26], [196, 26], [172, 0], [220, 0]
      ].forEach(([px, pz], idx) => {
        if (idx >= 6) return; // keep center sightlines open!
        addBox(px, 19.0, pz, 4.2, 14.0, 4.2, PAL.trim);
        addBox(px, 26.6, pz, 5.4, 1.2, 5.4, PAL.gold);
        addBrazier(px, 27.2, pz, idx < 2, 0.95);
      });
      // Easter Egg #1: Sunspire Sundial & Obelisk Ring (196, 12, 0)
      addBox(196, 12.3, 0, 18, 0.6, 18, PAL.gold, 1, { decorOnly: true });
      addBox(196, 12.7, 0, 11, 0.6, 11, PAL.stone, 1, { decorOnly: true });
      addBox(196, 22.0, 0, 3.0, 18.0, 3.0, PAL.slate);
      addBox(196, 32.0, 0, 2.0, 3.6, 2.0, PAL.gold);
      [[196, -8], [196, 8], [188, 0], [204, 0]].forEach(([rx, rz]) => {
        addBox(rx, 14.8, rz, 1.8, 5.0, 1.8, PAL.crimson, 1, { decorOnly: true });
      });

      // 7B. FAR EAST OFF-DECK: FLOATING CHESSBOARD ISLAND (Easter Egg #2)
      addBox(231, 13.5, -14, 10, 1.6, 10, PAL.stone);        // step 1 from X=226, Y=12
      addBox(239, 16.5, -16, 10, 1.6, 10, PAL.trim);         // step 2
      addBox(254, 19.0, -18, 24, 2.0, 24, PAL.dark, 1, { isDeck: true }); // top = 20.0
      // Instanced chessboard tiles (36 tiles -> 2 draw calls)
      {
        const tileGeo = new THREE.BoxGeometry(4, 0.24, 4);
        const lightMat = new THREE.MeshPhysicalMaterial({ color: 0xd6d3d1, roughness: 0.28, metalness: 0.08, clearcoat: 0.58, clearcoatRoughness: 0.16 });
        const darkMat  = new THREE.MeshPhysicalMaterial({ color: 0x1f1d1b, roughness: 0.22, metalness: 0.18, clearcoat: 0.72, clearcoatRoughness: 0.12 });
        const lightIM = new THREE.InstancedMesh(tileGeo, lightMat, 18);
        const darkIM  = new THREE.InstancedMesh(tileGeo, darkMat, 18);
        const dummy = new THREE.Object3D();
        let li = 0, di = 0;
        for (let cx = 0; cx < 6; cx++) {
          for (let cz = 0; cz < 6; cz++) {
            dummy.position.set(244 + cx * 4, 20.12, -28 + cz * 4);
            dummy.updateMatrix();
            if ((cx + cz) % 2 === 0) lightIM.setMatrixAt(li++, dummy.matrix);
            else darkIM.setMatrixAt(di++, dummy.matrix);
          }
        }
        lightIM.instanceMatrix.needsUpdate = true;
        darkIM.instanceMatrix.needsUpdate = true;
        lightIM.matrixAutoUpdate = false; lightIM.updateMatrix();
        darkIM.matrixAutoUpdate = false; darkIM.updateMatrix();
        scene.add(lightIM, darkIM);
      }

      // 7C. FAR WEST: ASHEN WATCHTOWER & RUINED AQUEDUCT (X = -222..-166, Z = -28..28, top = 8)
      // Ruined Aqueduct bridge from West Courtyard (X=-122, Y=4 -> X=-166, Y=8)
      addBox(-136, 4.8, 0, 28, 2.0, 12, PAL.stone);          // top = 5.8
      addBox(-158, 6.8, 0, 18, 2.0, 12, PAL.trim);           // top = 7.8
      [-136, -154].forEach(ax => {
        addBox(ax, -10.0, 0, 4.0, 28.0, 10.0, PAL.dark, 1, { decorOnly: true });
      });
      // Flanking stepping stones
      [-26, 26].forEach(rz => {
        addBox(-138, 5.4, rz, 12, 1.6, 10, PAL.slate);
        addBox(-156, 7.0, rz, 12, 1.4, 10, PAL.sand, 1, { isWobbly: true });
      });
      // Ashen Plaza (top = 8.0)
      addBox(-194, 6.5, 0, 56, 3.0, 56, PAL.deck, 1, { isDeck: true });
      addBox(-194, -1.0, 0, 40, 12.0, 40, PAL.dark);
      addBox(-194, -20.0, 0, 14, 30.0, 14, PAL.earth);
      [[-216, -22], [-216, 22], [-172, -22], [-172, 22]].forEach(([bx, bz], i) => {
        addBrazier(bx, 8.0, bz, i === 0, 1.0);
      });
      // Tall Ashen Watchtower (East face at X=-194 flush with ladder!)
      addBox(-201, 24.0, 0, 14, 32, 14, PAL.stone);          // Y=8..40, X=-208..-194
      addBox(-201, 41.0, 0, 14, 2.0, 14, PAL.slate);         // Y=40..42, flush!
      addBox(-207.2, 43.1, 0, 1.6, 2.2, 14, PAL.gold);       // back parapet only
      addBanner(-208.3, 38.0, 0, -Math.PI / 2, 3.4, 10.0, PAL.gold);
      addLadder(-193.45, 0, 8.0, 42.0, 'z');

      // 7D. FAR NORTH-EAST: FLOATING EMBER ISLES (loop linking East Deck <-> North Keep)
      // Route from East Deck (108, 16, 31) -> Ember Isles (130, 22, 172)
      addBox(112, 16.0, 48, 14, 2.0, 14, PAL.stone);
      addBox(118, 17.5, 72, 14, 1.4, 14, PAL.sand, 1, { isWobbly: true });
      addBox(122, 19.0, 96, 16, 2.0, 16, PAL.slate);
      addBox(126, 20.5, 122, 14, 1.4, 14, PAL.crimson, 1, { isDisappear: true });
      // Main Ember Isle Plaza (X=98..162, Z=144..198, top=22)
      addBox(130, 20.5, 172, 64, 3.0, 54, PAL.deck, 1, { isDeck: true });
      addBox(130, 12.0, 172, 42, 14.0, 36, PAL.dark);
      addBrazier(106, 22.0, 152, true, 1.0);
      addBrazier(154, 22.0, 152, false, 1.0);
      addBrazier(106, 22.0, 192, false, 1.0);
      addBrazier(154, 22.0, 192, false, 1.0);
      // Disappearing shortcut bridge linking Northern Keep (X=34, Y=0) -> Ember Isles (X=98, Y=22)
      for (let i = 0; i < 4; i++) {
        addBox(46 + i * 14, 3.5 + i * 5.0, 172, 11, 1.3, 12, i % 2 === 0 ? PAL.crimson : PAL.slate, 1, { isDisappear: true });
      }
      // Elevated Sky-Lantern Shrine archway (Easter Egg #4 base)
      addBox(130, 27.5, 184, 3.0, 11.0, 3.0, PAL.crimson);
      addBox(130, 27.5, 160, 3.0, 11.0, 3.0, PAL.crimson);
      addBox(130, 33.8, 172, 4.2, 2.2, 30.0, PAL.gold);

      // 7E. FAR NORTH-WEST: CLOUD SANCTUARY (loop linking West Courtyard <-> North Keep)
      addBox(-108, 6.0, 56, 14, 2.0, 14, PAL.glass, 0.62);
      addBox(-114, 10.0, 80, 14, 2.0, 14, PAL.slate);
      addBox(-120, 14.0, 104, 14, 2.0, 14, PAL.glass, 0.62);
      addBox(-126, 18.0, 128, 16, 2.0, 16, PAL.stone);
      // Main Cloud Sanctuary Deck (X=-162..-98, Z=144..198, top=22)
      addBox(-130, 20.5, 172, 64, 3.0, 54, PAL.trim, 1, { isDeck: true });
      addBox(-130, 13.0, 172, 44, 12.0, 38, PAL.slate);
      addBrazier(-154, 22.0, 152, false, 0.95);
      addBrazier(-106, 22.0, 152, true, 0.95);
      addBrazier(-154, 22.0, 192, false, 0.95);
      addBrazier(-106, 22.0, 192, false, 0.95);
      // Stepping-stone skywalk linking Northern Keep (X=-34, Y=0) -> Cloud Sanctuary (X=-98, Y=22)
      for (let i = 0; i < 4; i++) {
        addBox(-46 - i * 14, 3.5 + i * 5.0, 172, 11, 1.4, 12, i % 2 === 0 ? PAL.stone : PAL.glass, i % 2 === 0 ? 1 : 0.65);
      }

      // 7F. FAR SOUTH: GATEHOUSE OVERLOOK (X = -42..42, Z = -208..-154, top = 10)
      // Twin flanking staircases from Southern Overlook (Z=-129, Y=0) to Gatehouse (Z=-154, Y=10)
      [-26, 26].forEach(sx => {
        for (let i = 0; i < 4; i++) {
          addBox(sx, 1.2 + i * 2.5, -135 - i * 6.5, 11, 2.4, 8, i % 2 === 0 ? PAL.stone : PAL.trim);
        }
      });
      // Center narrow duel beam bridging across the chasm
      addBox(0, 9.2, -142.5, 6, 1.6, 28, PAL.slate);
      // Main Gatehouse Overlook Deck (top = 10.0)
      addBox(0, 8.5, -182, 84, 3.0, 56, PAL.deck, 1, { isDeck: true });
      addBox(0, 1.0, -182, 64, 12.0, 42, PAL.dark);
      // Twin Gatehouse Pylons framing the southern horizon
      [-18, 18].forEach(gx => {
        addBox(gx, 22.0, -172, 8, 24, 8, PAL.stone);
        addBox(gx, 34.8, -172, 10, 1.6, 10, PAL.gold);
        addBrazier(gx, 35.6, -172, true, 1.15);
      });
      addBox(0, 31.0, -172, 30, 3.2, 6, PAL.crimson);
      addBanner(0, 29.4, -168.5, Math.PI, 4.2, 8.2, PAL.gold);

      // 7G. DEEP FLANKING ROUTE: UNDER-CITADEL CATWALK (Y = -22, runs under courtyard!)
      addBox(0, -23.0, 32, 14, 2.0, 212, PAL.dark, 1, { isDeck: true }); // Z = -74..138, top = -22
      // Wider central shrine room beneath courtyard spawn
      addBox(0, -23.0, 0, 34, 2.0, 34, PAL.stone, 1, { isDeck: true });
      // Side landing tabs & verified flush ladders up to South Courtyard and North Keep
      addBox(-20, -23.0, -34, 16, 2.0, 14, PAL.slate);
      addLadder(-24, -37.55, -22.0, 0.0, 'x');
      addBox(20, -23.0, 144, 16, 2.0, 14, PAL.slate);
      addLadder(24, 147.45, -22.0, 0.0, 'x');

      // --- 8. DISTANT FLOATING CITADEL MONOLITHS (framing the expanded skyline) ---
      [
        [-140, -22, -165, 16, 36, 16, PAL.dark],
        [152, -26, -172, 18, 40, 18, PAL.earth],
        [-255, 6, 98, 18, 48, 18, PAL.stone],
        [262, 10, 96, 18, 46, 18, PAL.dark],
        [-248, -18, -110, 20, 42, 20, PAL.earth],
        [258, -16, -128, 22, 44, 22, PAL.stone],
        [0, -36, 286, 32, 64, 20, PAL.dark],
        [0, -34, -278, 28, 58, 20, PAL.earth]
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
        { type: 'speed', label: 'Speed Coil', color: 0x38bdf8, x: -78, y: 0.0, z: 32, respawn: 24, dur: 10 },
        { type: 'jump',  label: 'Gravity Coil', color: 0x22d3ee, x: 78,  y: 0.0, z: 32, respawn: 24, dur: 12 },
        { type: 'ghost', label: 'Ghost Blade',  color: 0xa855f7, x: 0,   y: 10.0, z: -182, respawn: 30, dur: 8 }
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
          if (player._wasGhostBuff !== isGhost) {
            player._wasGhostBuff = isGhost;
            playerRig.root.traverse(obj => {
              if (obj.isMesh && obj.material && !obj.material.isShaderMaterial) {
                obj.material.transparent = isGhost || obj.material.opacity < 1;
                obj.material.opacity = isGhost ? 0.32 : 1.0;
              }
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

