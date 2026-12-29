// Third-person camera controller with spring-arm collision avoidance
    // Ray vs AABB slab test for third-person camera spring-arm collision avoidance
    function rayHitAABB(ox, oy, oz, dx, dy, dz, maxDist, p, pad) {
      let tmin = 0, tmax = maxDist;
      const minX = p.minX - pad, maxX = p.maxX + pad;
      const minY = p.minY - pad, maxY = p.maxY + pad;
      const minZ = p.minZ - pad, maxZ = p.maxZ + pad;

      // Avoid snapping camera inward to minDist when the player stands flush inside the pad box
      if (ox > minX && ox < maxX && oy > minY && oy < maxY && oz > minZ && oz < maxZ) return maxDist;

      if (Math.abs(dx) < 1e-6) { if (ox < minX || ox > maxX) return maxDist; }
      else {
        let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return maxDist;
      }
      if (Math.abs(dy) < 1e-6) { if (oy < minY || oy > maxY) return maxDist; }
      else {
        let t1 = (minY - oy) / dy, t2 = (maxY - oy) / dy;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return maxDist;
      }
      if (Math.abs(dz) < 1e-6) { if (oz < minZ || oz > maxZ) return maxDist; }
      else {
        let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return maxDist;
      }
      return tmin >= 0 && tmin < maxDist ? tmin : maxDist;
    }

    function updateCamera(dt) {
      if (window.inStartMenu) {
        window.__menuOrbitAngle = (window.__menuOrbitAngle || 0.4) + dt * 0.13;
        const a = window.__menuOrbitAngle;
        const r = 68;
        camera.position.set(Math.cos(a) * r, 24 + Math.sin(a * 0.7) * 4, Math.sin(a) * r);
        camera.lookAt(0, 6, 12);
        return;
      }
      // 1. Deadzone tracking anchor (ignores micro-jitter & small hops while staying locked on runs)
      const headX = player.pos.x;
      const headY = player.pos.y + 3.6;
      const headZ = player.pos.z;
      const dzH = 0.08;
      const dzV = 0.08; // Tight vertical tracking so jumps, climbing, and drops follow smoothly like real Roblox

      const offX = headX - camState.anchor.x;
      const offY = headY - camState.anchor.y;
      const offZ = headZ - camState.anchor.z;
      if (Math.abs(offX) > dzH) camState.anchor.x += offX - Math.sign(offX) * dzH;
      if (Math.abs(offZ) > dzH) camState.anchor.z += offZ - Math.sign(offZ) * dzH;
      if (Math.abs(offY) > dzV) camState.anchor.y += offY - Math.sign(offY) * dzV;

      // 2. Subtle velocity look-ahead (tight cap prevents drifting away from player on horizontal runs)
      const hSpeed = Math.hypot(player.vel.x, player.vel.z);
      const maxLead = 0.55;
      const leadScale = hSpeed > 1.8 ? Math.min(1, hSpeed / 16) * maxLead / hSpeed : 0;
      const targetLX = player.vel.x * leadScale;
      const targetLZ = player.vel.z * leadScale;
      const leadLambda = leadScale > 0 ? 5.5 : 7.0;
      const leadAlpha = 1 - Math.exp(-leadLambda * dt);
      camState.lookAhead.x += (targetLX - camState.lookAhead.x) * leadAlpha;
      camState.lookAhead.z += (targetLZ - camState.lookAhead.z) * leadAlpha;

      // 3. Per-axis frame-rate-independent exponential damping
      //    Horizontal stays locked tight (18); vertical tracks crisply on jumps, climbs, and falls (14–18)
      const aH = 1 - Math.exp(-18 * dt);
      const vLambda = (player.climbing || player.vel.y < -25) ? 18 : 14; // Responsive vertical follow across jumps & falls
      const aV = 1 - Math.exp(-vLambda * dt);
      camState.focus.x += ((camState.anchor.x + camState.lookAhead.x) - camState.focus.x) * aH;
      camState.focus.z += ((camState.anchor.z + camState.lookAhead.z) - camState.focus.z) * aH;
      camState.focus.y += (camState.anchor.y - camState.focus.y) * aV;

      const zoomAlpha = 1 - Math.exp(-10 * dt);
      camState.dist += (camState.targetDist - camState.dist) * zoomAlpha;

      // Slightly tighter horizontal pullback at low/horizontal camera pitch so character stays framed close
      const pitchFactor = 0.80 + 0.20 * Math.abs(Math.sin(camState.pitch));
      const desiredDist = camState.dist * pitchFactor;

      // 4. Spherical offset from zero-lag mouse yaw/pitch (no input lag on rotation!)
      const cosP = Math.cos(camState.pitch);
      const dx = Math.sin(camState.yaw) * cosP;
      const dy = Math.sin(camState.pitch);
      const dz = Math.cos(camState.yaw) * cosP;

      // 5. Spring-arm collision avoidance (ignore vanished tiles & tiny ladder rungs so thin parts don't spasm zoom)
      let hitDist = desiredDist;
      const targetShoulder = player.shiftLock ? 1.65 : 0;
      camState.shoulderOffset = (camState.shoulderOffset || 0) + (targetShoulder - (camState.shoulderOffset || 0)) * (1 - Math.exp(-14 * dt));
      const rightX = Math.cos(camState.yaw);
      const rightZ = -Math.sin(camState.yaw);
      const ox = camState.focus.x + rightX * camState.shoulderOffset;
      const oy = camState.focus.y;
      const oz = camState.focus.z + rightZ * camState.shoulderOffset;
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.active === false) continue;
        if (p.h <= 1.5 && Math.min(p.w, p.d) <= 2.5) continue;
        const t = rayHitAABB(ox, oy, oz, dx, dy, dz, hitDist, p, 0.72);
        if (t < hitDist) hitDist = t;
      }
      hitDist = Math.max(3.6, hitDist);

      // Asymmetric collision return: fast pull-in (~0.05s), smooth ease-out without excessive overshoot
      const colLambda = hitDist < camState.collisionDist ? 38 : 8.0;
      camState.collisionDist += (hitDist - camState.collisionDist) * (1 - Math.exp(-colLambda * dt));

      let shakeX = 0, shakeY = 0;
      if (camState.trauma && camState.trauma > 0) {
        camState.trauma = Math.max(0, camState.trauma - dt * 1.15);
        const amt = camState.trauma * camState.trauma * 1.25; // tiny capped translational kick
        shakeX = (Math.random() - 0.5) * amt;
        shakeY = (Math.random() - 0.5) * amt;
      }
      camera.position.set(
        ox + dx * camState.collisionDist + shakeX,
        oy + dy * camState.collisionDist + shakeY,
        oz + dz * camState.collisionDist
      );
      camera.lookAt(
        camState.focus.x + rightX * camState.shoulderOffset,
        camState.focus.y,
        camState.focus.z + rightZ * camState.shoulderOffset
      );

      // 6. Subtle speed-sense FOV kick while actively sprinting (never distorts resting/walk framing)
      const baseFov = (camera.userData && camera.userData.baseFov) ? camera.userData.baseFov : 58;
      const isSprintDash = Boolean(player.sprinting) && !player.flying && !player.climbing && player.grounded && hSpeed > (player.walkSpeed || 16) * 1.25;
      const targetFov = baseFov + (isSprintDash ? 4.5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8.5 * dt));
        camera.updateProjectionMatrix();
      }
    }

