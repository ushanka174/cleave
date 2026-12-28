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
      alive: true,
      voidReported: false,
      face: 'smile',
      blinkOffset: Math.random() * 4.2
    };

    const camState = { yaw: Math.PI, pitch: 0.34, dist: 16, targetDist: 16, collisionDist: 16, anchor: new THREE.Vector3(0, 3.6, -18), focus: new THREE.Vector3(0, 3.6, -18), lookAhead: new THREE.Vector3(0, 0, 0), trauma: 0, dragging: false, lastX: 0, lastY: 0 };
    const keys = {};
    const touch = { joyX: 0, joyY: 0, forceShow: false };

    function buildSFOTHMap() {
      // Warm sunset lighting harmonized with classic fiery SFOTH skybox
      scene.add(new THREE.HemisphereLight(0xffc399, 0x4a2f22, 0.92));
      const sun = new THREE.DirectionalLight(0xffe0b2, 1.18);
      sun.position.copy(SUN_OFFSET);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10; sun.shadow.camera.far = 280;
      const sc = 72;
      sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc; sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
      sun.shadow.bias = -0.00025;
      sun.shadow.normalBias = 0.04;
      scene.add(sun);
      scene.add(sun.target);
      sunRef = sun;

      // Panoramic Sea & Sky Skybox Dome
      const skyTex = new THREE.TextureLoader().load(SKYBOX_SRC);
      skyTex.encoding = THREE.sRGBEncoding;
      skyTex.mapping = THREE.EquirectangularReflectionMapping;
      scene.add(new THREE.Mesh(
        new THREE.SphereGeometry(520, 48, 32),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
      ));

      // Build all 568 SFOTH blocks using world-scale per-face stud UV tiling
      const matCache = new Map();
      const tileTopMat = new THREE.MeshStandardMaterial({
        map: getSFOTHTileTexture(), roughness: 0.62, metalness: 0.05
      });
      const { colors, blocks } = SFOTH_DATA;

      blocks.forEach(b => {
        const [cx, cy, cz, w, h, d, cIdx, alpha] = b;
        if (w < 0.05 || h < 0.05 || d < 0.05) return;
        const hex = '#' + colors[cIdx];
        const key = `${hex}_${alpha}`;
        let mat = matCache.get(key);
        if (!mat) {
          const isTrans = alpha < 0.95;
          mat = new THREE.MeshStandardMaterial({
            map: getBaseStudTexture(hex), roughness: 0.58, metalness: 0.06,
            transparent: isTrans, opacity: isTrans ? alpha : 1
          });
          matCache.set(key, mat);
        }
        // Apply classic SFOTH checkered stone floor tiles to the main central & deck platforms near Y=0
        const maxY = cy + h / 2;
        const isSFOTHDeck = (alpha > 0.95 && hex === '#693e23' && w >= 16 && d >= 16 && Math.abs(maxY) <= 1.8);
        const geo = new THREE.BoxGeometry(w, h, d);
        const uv = geo.attributes.uv;
        const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let f = 0; f < 6; f++) {
          const [su, sv] = dims[f];
          const repeat = (isSFOTHDeck && f === 2) ? 8 : 4;
          for (let v = 0; v < 4; v++) {
            const idx = f * 4 + v;
            uv.setXY(idx, uv.getX(idx) * (su / repeat), uv.getY(idx) * (sv / repeat));
          }
        }
        uv.needsUpdate = true;
        // Identify classic SFOTH Disappearing Tiles (16x1.2x16 red/grey checkerboard at z=59..178)
        const isDisappearTile = (alpha > 0.95 && Math.abs(w - 16) < 0.5 && Math.abs(d - 16) < 0.5 && h <= 2.0 && (hex === '#c52315' || hex === '#635f62') && cz >= 50 && cz <= 190);
        // Identify classic SFOTH Wobbly Plates (18x1.2x18 light orange #db863f plates)
        const isWobblyPlate = (alpha > 0.95 && Math.abs(w - 18) < 0.5 && Math.abs(d - 18) < 0.5 && h <= 2.0 && hex === '#db863f');

        // Disappearing tiles need their own cloned material so each fades/vanishes independently
        const tileMat = isDisappearTile ? new THREE.MeshStandardMaterial({
          map: getBaseStudTexture(hex), roughness: 0.58, metalness: 0.06, transparent: true, opacity: 1
        }) : null;
        const blockMats = isSFOTHDeck ? [mat, mat, tileTopMat, mat, mat, mat] : (tileMat || mat);
        const mesh = new THREE.Mesh(geo, blockMats);
        mesh.position.set(cx, cy, cz);
        mesh.receiveShadow = true;
        mesh.castShadow = (alpha > 0.9);
        scene.add(mesh);

        const plat = {
          x: cx, y: cy, z: cz, w, h, d,
          minX: cx - w/2, maxX: cx + w/2,
          minY: cy - h/2, maxY: cy + h/2,
          minZ: cz - d/2, maxZ: cz + d/2,
          active: true,
          isDisappearTile,
          isWobblyPlate,
          tiltX: 0,
          tiltZ: 0
        };
        platforms.push(plat);

        if (isDisappearTile) {
          // Staggered classic SFOTH disappear/respawn cycle
          const seedPhase = Math.abs(Math.sin(cx * 0.73 + cz * 0.41));
          disappearingTiles.push({
            mesh, mat: tileMat, plat,
            timer: seedPhase * 12.0,
            seedOffset: seedPhase * 12.0,
            solidDur: 8.5 + seedPhase * 3.5,
            warnDur: 1.8,
            goneDur: 3.0
          });
        } else if (isWobblyPlate) {
          wobblyPlates.push({
            mesh, plat,
            baseY: cy,
            baseMaxY: cy + h / 2,
            baseMinY: cy - h / 2,
            tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, dip: 0, velDip: 0
          });
        }
      });

      // SpawnLocation decal pad right on the main 64x64 central SFOTH arena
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

      // Automatically build climbable ladder volumes from vertical stacks of >=3 thin rungs
      const rungGroups = new Map();
      for (let i = 0; i < blocks.length; i++) {
        const [cx, cy, cz, w, h, d] = blocks[i];
        if (h <= 1.5 && Math.min(w, d) <= 2.5 && Math.max(w, d) <= 6.0) {
          const k = `${Math.round(cx)}_${Math.round(cz)}`;
          if (!rungGroups.has(k)) rungGroups.set(k, []);
          rungGroups.get(k).push({ cx, cy, cz, w, h, d });
        }
      }
      rungGroups.forEach(list => {
        if (list.length < 3) return;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        list.forEach(r => {
          minX = Math.min(minX, r.cx - r.w / 2); maxX = Math.max(maxX, r.cx + r.w / 2);
          minY = Math.min(minY, r.cy - r.h / 2); maxY = Math.max(maxY, r.cy + r.h / 2);
          minZ = Math.min(minZ, r.cz - r.d / 2); maxZ = Math.max(maxZ, r.cz + r.d / 2);
        });
        ladders.push({ minX, maxX, minY, maxY, minZ, maxZ });
      });

      // Set void kill plane dynamically (match server's -260 cap so client never teleports before server)
      let lowestY = Infinity;
      for (let i = 0; i < platforms.length; i++) {
        if (platforms[i].minY < lowestY) lowestY = platforms[i].minY;
      }
      if (isFinite(lowestY)) voidY = Math.max(-260, lowestY - 20);
    }


    function updateSFOTHMechanisms(dt) {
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

