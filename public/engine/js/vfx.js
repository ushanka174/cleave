// Sword combat & environment VFX helpers
    const _vfxGeoCache = {};
    const _vfxMatCache = {};
    function _getSharedGeo(key, factory) {
      if (!_vfxGeoCache[key]) _vfxGeoCache[key] = factory();
      return _vfxGeoCache[key];
    }
    function _getSharedMat(key, factory) {
      if (!_vfxMatCache[key]) _vfxMatCache[key] = factory();
      return _vfxMatCache[key];
    }
    function spawnParticles(pos, colorHex, count = 8, speed = 8) {
      const geo = _getSharedGeo('part', () => new THREE.BoxGeometry(0.28, 0.28, 0.28));
      const mat = _getSharedMat('part_' + colorHex, () => new THREE.MeshBasicMaterial({ color: colorHex }));
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(pos);
        scene.add(m);
        const a = Math.random() * Math.PI * 2, spd = (0.3 + Math.random()*0.7) * speed;
        particles.push({ mesh: m, vel: new THREE.Vector3(Math.cos(a)*spd, 3 + Math.random()*speed*0.7, Math.sin(a)*spd), life: 0.35 + Math.random()*0.28, maxLife: 0.63 });
      }
    }

    let _smearTex = null;
    function getSmearTexture(isLunge) {
      if (!isLunge && _smearTex) return _smearTex;
      const c = document.createElement('canvas');
      c.width = 256; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 64);
      // Tapered arc smear: bright razor leading edge fading into soft tail
      const g = ctx.createLinearGradient(0, 0, 256, 0);
      if (isLunge) {
        g.addColorStop(0.0, 'rgba(245, 205, 48, 0.0)');
        g.addColorStop(0.35, 'rgba(255, 232, 120, 0.45)');
        g.addColorStop(0.85, 'rgba(255, 255, 255, 0.96)');
        g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      } else {
        g.addColorStop(0.0, 'rgba(186, 230, 253, 0.0)');
        g.addColorStop(0.45, 'rgba(224, 242, 254, 0.42)');
        g.addColorStop(0.86, 'rgba(255, 255, 255, 0.98)');
        g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 64);
      // Fade outer/inner edges softly
      const v = ctx.createLinearGradient(0, 0, 0, 64);
      v.addColorStop(0.0, 'rgba(0,0,0,0)');
      v.addColorStop(0.3, 'rgba(0,0,0,1)');
      v.addColorStop(0.85, 'rgba(0,0,0,1)');
      v.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 256, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      if (!isLunge) _smearTex = tex;
      return tex;
    }

    function spawnSlashArc(pos, yaw, isLunge, comboStep = 0, weaponId = 'classic') {
      const wSkin = (typeof getWeaponSkin === 'function') ? getWeaponSkin(weaponId) : { trailCore: 0xfff8dc, trailGlow: 0xf5cd30 };
      if (isLunge) {
        // Piercing thrust streak + small shock ring aligned along +Z forward
        const group = new THREE.Group();
        group.position.set(pos.x, pos.y + 3.05, pos.z);
        group.rotation.y = yaw;

        const coreGeo = _getSharedGeo('lungeCore', () => {
          const g = new THREE.ConeGeometry(0.42, 4.6, 12, 1, true);
          g.rotateX(Math.PI / 2);
          return g;
        });
        const coreMat = new THREE.MeshBasicMaterial({
          color: wSkin.trailCore, transparent: true, opacity: 0.92, toneMapped: false,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.userData.isSharedVfx = true;
        core.position.z = 3.1;
        group.add(core);

        const glowGeo = _getSharedGeo('lungeGlow', () => {
          const g = new THREE.ConeGeometry(0.88, 5.1, 12, 1, true);
          g.rotateX(Math.PI / 2);
          return g;
        });
        const glowMat = new THREE.MeshBasicMaterial({
          color: wSkin.trailGlow, transparent: true, opacity: 0.56, toneMapped: false,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.userData.isSharedVfx = true;
        glow.position.z = 2.9;
        group.add(glow);

        const ringGeo = _getSharedGeo('lungeRing', () => new THREE.RingGeometry(0.55, 0.92, 20));
        const ringMat = new THREE.MeshBasicMaterial({
          color: wSkin.trailGlow, transparent: true, opacity: 0.88, toneMapped: false,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.userData.isSharedVfx = true;
        ring.position.z = 1.65;
        group.add(ring);

        scene.add(group);
        slashArcs.push({ mesh: group, isGroup: true, isLunge: true, spinDir: 0, life: 0.20, maxLife: 0.20 });
        return;
      }

      // Layered crescent smear ribbon matching forehand (0) vs backhand (1) cut plane
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y + 3.0, pos.z);
      const isBackhand = (comboStep % 2 === 1);
      group.rotation.order = 'YXZ';
      group.rotation.y = yaw - Math.PI / 2 + (isBackhand ? -0.28 : 0.28);
      group.rotation.z = isBackhand ? -0.34 : 0.26;
      group.rotation.x = 0.08;

      const innerGeo = _getSharedGeo(isBackhand ? 'slashInnerBack' : 'slashInnerFore', () => {
        const g = new THREE.RingGeometry(2.55, 3.85, 28, 1, -1.05, 2.1);
        g.rotateX(-Math.PI / 2);
        const uvs = g.attributes.uv;
        for (let i = 0; i < uvs.count; i++) {
          const px = g.attributes.position.getX(i);
          const pz = g.attributes.position.getZ(i);
          const r = Math.hypot(px, pz);
          const a = Math.atan2(pz, px);
          const u = THREE.MathUtils.clamp((a + 1.05) / 2.1, 0, 1);
          uvs.setXY(i, isBackhand ? (1 - u) : u, (r - 2.55) / (3.85 - 2.55));
        }
        return g;
      });
      const coreMat = new THREE.MeshBasicMaterial({
        map: getSmearTexture(false), color: 0xffffff,
        transparent: true, opacity: 0.94, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending
      });
      const coreMesh = new THREE.Mesh(innerGeo, coreMat);
      coreMesh.userData.isSharedVfx = true;
      group.add(coreMesh);

      const outerGeo = _getSharedGeo('slashOuter', () => {
        const g = new THREE.RingGeometry(2.2, 4.25, 24, 1, -1.0, 2.0);
        g.rotateX(-Math.PI / 2);
        return g;
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xfde68a, transparent: true, opacity: 0.36,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.userData.isSharedVfx = true;
      outerMesh.position.y = -0.02;
      group.add(outerMesh);

      scene.add(group);
      slashArcs.push({
        mesh: group, isGroup: true, isLunge: false,
        spinDir: isBackhand ? -1 : 1, life: 0.17, maxLife: 0.17
      });
    }

    function spawnTipSparks(pos, yaw, isLunge, comboStep = 0) {
      const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      const side = isLunge ? 0 : ((comboStep % 2 === 1) ? -0.9 : 0.9);
      const origin = new THREE.Vector3(
        pos.x + fwdX * (isLunge ? 4.4 : 3.2) + rightX * side,
        pos.y + (isLunge ? 3.05 : 2.95),
        pos.z + fwdZ * (isLunge ? 4.4 : 3.2) + rightZ * side
      );
      const count = isLunge ? 10 : 6;
      const geo = _getSharedGeo('spark', () => new THREE.BoxGeometry(0.16, 0.16, 0.42));
      const mat = _getSharedMat(isLunge ? 'spark_lunge' : 'spark_slash', () => new THREE.MeshBasicMaterial({ color: isLunge ? 0xfde047 : 0xfffbeb, transparent: true, opacity: 0.95 }));
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(origin);
        const spread = (Math.random() - 0.5) * 9;
        const vel = new THREE.Vector3(
          fwdX * (isLunge ? 10 + Math.random() * 8 : 5 + Math.random() * 5) + rightX * spread,
          2.5 + Math.random() * 6,
          fwdZ * (isLunge ? 10 + Math.random() * 8 : 5 + Math.random() * 5) + rightZ * spread
        );
        m.lookAt(origin.clone().add(vel));
        scene.add(m);
        particles.push({ mesh: m, vel, life: 0.18 + Math.random() * 0.14, maxLife: 0.32, isSpark: true });
      }
    }

    function spawnGroundDust(pos, yaw) {
      const backX = -Math.sin(yaw), backZ = -Math.cos(yaw);
      const geo = _getSharedGeo('dust', () => new THREE.BoxGeometry(0.38, 0.32, 0.38));
      const mat = _getSharedMat('dust', () => new THREE.MeshBasicMaterial({ color: 0xb8b2a8, transparent: true, opacity: 0.55 }));
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(
          pos.x + backX * 0.7 + (Math.random() - 0.5) * 1.4,
          pos.y + 0.25,
          pos.z + backZ * 0.7 + (Math.random() - 0.5) * 1.4
        );
        scene.add(m);
        const vel = new THREE.Vector3(
          backX * (4 + Math.random() * 4) + (Math.random() - 0.5) * 3.5,
          1.8 + Math.random() * 2.8,
          backZ * (4 + Math.random() * 4) + (Math.random() - 0.5) * 3.5
        );
        particles.push({ mesh: m, vel, life: 0.28 + Math.random() * 0.16, maxLife: 0.44 });
      }
    }

    function spawnRunPuff(pos, yaw, side = 1) {
      const backX = -Math.sin(yaw), backZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      const geo = _getSharedGeo('runDust', () => new THREE.BoxGeometry(0.24, 0.20, 0.24));
      const mat = _getSharedMat('dust', () => new THREE.MeshBasicMaterial({ color: 0xb8b2a8, transparent: true, opacity: 0.55 }));
      const footX = pos.x + rightX * (0.48 * side) + backX * 0.35;
      const footZ = pos.z + rightZ * (0.48 * side) + backZ * 0.35;
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(
          footX + (Math.random() - 0.5) * 0.35,
          pos.y + 0.18 + Math.random() * 0.12,
          footZ + (Math.random() - 0.5) * 0.35
        );
        scene.add(m);
        const vel = new THREE.Vector3(
          backX * (2.6 + Math.random() * 2.8) + rightX * side * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 1.2,
          1.2 + Math.random() * 1.9,
          backZ * (2.6 + Math.random() * 2.8) + rightZ * side * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 1.2
        );
        particles.push({ mesh: m, vel, life: 0.22 + Math.random() * 0.14, maxLife: 0.36 });
      }
    }


