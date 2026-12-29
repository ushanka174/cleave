// Three.js scene, lighting, shadows, SFOTH IV map builder, and dynamic arena mechanisms
    // ---------------- Scene, SFOTH Map & Entities ----------------
    let scene, camera, renderer;
    let platforms = [];
    let voidY = -267.6;
    const ladders = [];
    const wobblyPlates = [];
    const disappearingTiles = [];
    let sunRef = null;
    const SUN_OFFSET = new THREE.Vector3(58, 96, 44);
    let particles = [];
    let slashArcs = [];
    let bots = [];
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

    const BOT_PRESETS = [
      { name: 'Brick', head: 0xfcd5b5, torso: 0xc52315, leftArm: 0xfcd5b5, rightArm: 0xfcd5b5, leftLeg: 0x1e293b, rightLeg: 0x1e293b, spawn: [18, 0.0, 16] },
      { name: 'Knight', head: 0xd1d5db, torso: 0x1f2937, leftArm: 0xd1d5db, rightArm: 0xd1d5db, leftLeg: 0x374151, rightLeg: 0x374151, spawn: [-18, 0.0, 18] },
      { name: 'Builder', head: 0xf5cd30, torso: 0xea580c, leftArm: 0xf5cd30, rightArm: 0xf5cd30, leftLeg: 0x334155, rightLeg: 0x334155, spawn: [0, 0.0, 22] }
    ];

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
      alive: true,
      voidReported: false,
      face: 'smile',
      blinkOffset: Math.random() * 4.2
    };

    const camState = { yaw: Math.PI, pitch: 0.34, dist: 16, targetDist: 16, collisionDist: 16, anchor: new THREE.Vector3(0, 3.6, -18), focus: new THREE.Vector3(0, 3.6, -18), lookAhead: new THREE.Vector3(0, 0, 0), trauma: 0, dragging: false, lastX: 0, lastY: 0 };
    const keys = {};
    const touch = { joyX: 0, joyY: 0, forceShow: false };

    const ambientProps = { flames: [], banners: [], embers: null, lights: [], time: 0 };

    function buildSFOTHMap() {
      // Warm sunset lighting harmonized with the fiery crimson-gold skybox
      scene.add(new THREE.HemisphereLight(0xffb88c, 0x5c3622, 0.98));
      const sun = new THREE.DirectionalLight(0xffdfb0, 1.24);
      sun.position.copy(SUN_OFFSET);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10; sun.shadow.camera.far = 290;
      const sc = 78;
      sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc; sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
      sun.shadow.bias = -0.00025;
      sun.shadow.normalBias = 0.04;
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

      // --- 7. DISTANT FLOATING CITADEL MONOLITHS & RUINED ARCHES (scenery depth) ---
      [
        [-72, -16, -78, 12, 26, 12, PAL.dark],
        [82, -20, 88, 14, 30, 14, PAL.earth],
        [-144, 4, 68, 11, 22, 11, PAL.stone],
        [148, 8, -72, 12, 24, 12, PAL.dark],
        [-138, -24, -84, 16, 18, 16, PAL.earth],
        [56, -26, 152, 11, 28, 11, PAL.stone],
        [-56, -26, 152, 11, 28, 11, PAL.stone],
        [190, 2, 112, 16, 42, 16, PAL.dark],
        [-195, -6, 120, 18, 46, 18, PAL.earth],
        [184, -12, -128, 16, 38, 16, PAL.dark],
        [-180, -14, -135, 15, 34, 15, PAL.stone],
        [0, -32, 246, 26, 52, 16, PAL.dark],
        [0, -30, -198, 22, 48, 16, PAL.earth]
      ].forEach(([x, y, z, w, h, d, col]) => addBox(x, y, z, w, h, d, col, 1, { decorOnly: true }));

      // Instantiate meshes & physics platforms from original block list
      blocks.forEach(b => {
        const { cx, cy, cz, w, h, d, hex, alpha, isDeck, isDisappear, isWobbly, decorOnly } = b;
        if (w < 0.05 || h < 0.05 || d < 0.05) return;
        const key = `${hex}_${alpha}`;
        let mat = matCache.get(key);
        if (!mat) {
          const isTrans = alpha < 0.95;
          mat = new THREE.MeshStandardMaterial({
            map: getBaseStudTexture(hex), roughness: isTrans ? 0.25 : 0.58, metalness: isTrans ? 0.18 : 0.06,
            transparent: isTrans, opacity: isTrans ? alpha : 1
          });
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

        const tileMat = isDisappear ? new THREE.MeshStandardMaterial({
          map: getBaseStudTexture(hex), roughness: 0.58, metalness: 0.06, transparent: true, opacity: 1
        }) : null;
        const blockMats = isDeck ? [mat, mat, tileTopMat, mat, mat, mat] : (tileMat || mat);
        const mesh = new THREE.Mesh(geo, blockMats);
        mesh.position.set(cx, cy, cz);
        mesh.receiveShadow = !decorOnly;
        mesh.castShadow = (alpha > 0.9 && !decorOnly);
        scene.add(mesh);

        if (decorOnly) return;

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
      });

      // Instantiate glowing citadel braziers
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.72, metalness: 0.45 });
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.90 });
      const bowlGeo = new THREE.CylinderGeometry(1.15, 0.72, 1.0, 8);
      const footGeo = new THREE.CylinderGeometry(0.42, 0.68, 0.7, 6);
      const flameGeo = new THREE.ConeGeometry(0.75, 2.1, 7);
      const coreGeo = new THREE.ConeGeometry(0.42, 1.35, 6);
      brazierCoords.forEach((b, i) => {
        const g = new THREE.Group();
        g.position.set(b.x, b.baseY, b.z);
        g.scale.setScalar(b.scale);
        const foot = new THREE.Mesh(footGeo, ironMat);
        foot.position.y = 0.35;
        const bowl = new THREE.Mesh(bowlGeo, ironMat);
        bowl.position.y = 1.05;
        const outer = new THREE.Mesh(flameGeo, flameMat);
        outer.position.y = 2.2;
        const core = new THREE.Mesh(coreGeo, emberMat);
        core.position.y = 1.9;
        g.add(foot, bowl, outer, core);
        scene.add(g);
        ambientProps.flames.push({ outer, core, phase: i * 1.37 });
        if (b.withLight) {
          const pl = new THREE.PointLight(0xff8c3a, 1.15, 28, 1.8);
          pl.position.set(b.x, b.baseY + 2.8 * b.scale, b.z);
          scene.add(pl);
          ambientProps.lights.push({ light: pl, phase: i * 1.73, base: 1.15 });
        }
      });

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

      // Drifting rising sky embers surrounding the heights
      const emberCount = 140;
      const ePos = new Float32Array(emberCount * 3);
      for (let i = 0; i < emberCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 28 + Math.random() * 145;
        ePos[i * 3] = Math.cos(ang) * rad;
        ePos[i * 3 + 1] = -36 + Math.random() * 96;
        ePos[i * 3 + 2] = Math.sin(ang) * rad;
      }
      const emberGeo = new THREE.BufferGeometry();
      emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      const emberPts = new THREE.Points(
        emberGeo,
        new THREE.PointsMaterial({ color: 0xffd27a, size: 1.05, transparent: true, opacity: 0.78, depthWrite: false })
      );
      scene.add(emberPts);
      ambientProps.embers = emberPts;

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
        const flick = 0.88 + Math.sin(t * 11.5 + f.phase) * 0.14 + Math.cos(t * 19.3 + f.phase * 2) * 0.08;
        f.outer.scale.set(0.95 + (flick - 0.88) * 0.4, flick, 0.95 + (flick - 0.88) * 0.4);
        f.core.scale.set(1, 0.9 + Math.sin(t * 15.2 + f.phase) * 0.16, 1);
      }
      for (let i = 0; i < ambientProps.lights.length; i++) {
        const l = ambientProps.lights[i];
        l.light.intensity = l.base * (0.9 + Math.sin(t * 9.8 + l.phase) * 0.12 + Math.cos(t * 16.4 + l.phase) * 0.06);
      }
      for (let i = 0; i < ambientProps.banners.length; i++) {
        const b = ambientProps.banners[i];
        b.pivot.rotation.x = 0.08 + Math.sin(t * 2.8 + b.phase) * 0.08;
        b.cloth.rotation.x = Math.sin(t * 4.4 + b.phase) * 0.05;
      }
      if (ambientProps.embers) {
        const pos = ambientProps.embers.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + (2.6 + (i % 5) * 0.55) * dt;
          if (y > 62) y = -38;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }

    function updateSFOTHMechanisms(dt) {
      updateMapAmbience(dt);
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

