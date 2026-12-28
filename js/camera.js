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
      // 1. Deadzone tracking anchor (ignores micro-jitter & small hops while staying locked on runs)
      const headX = player.pos.x;
      const headY = player.pos.y + 3.6;
      const headZ = player.pos.z;
      const dzH = 0.22;
      const dzV = 0.08; // Tight vertical tracking so jumps, climbing, and drops follow smoothly like real Roblox

      const offX = headX - camState.anchor.x;
      const offY = headY - camState.anchor.y;
      const offZ = headZ - camState.anchor.z;
      if (Math.abs(offX) > dzH) camState.anchor.x += offX - Math.sign(offX) * dzH;
      if (Math.abs(offZ) > dzH) camState.anchor.z += offZ - Math.sign(offZ) * dzH;
      if (Math.abs(offY) > dzV) camState.anchor.y += offY - Math.sign(offY) * dzV;

      // 2. Smooth velocity look-ahead (leads slightly ahead of travel, decays back to 0 when stopped)
      const hSpeed = Math.hypot(player.vel.x, player.vel.z);
      const maxLead = 2.0;
      const leadScale = hSpeed > 1.2 ? Math.min(1, hSpeed / 16) * maxLead / hSpeed : 0;
      const targetLX = player.vel.x * leadScale;
      const targetLZ = player.vel.z * leadScale;
      const leadLambda = leadScale > 0 ? 5.5 : 4.2;
      const leadAlpha = 1 - Math.exp(-leadLambda * dt);
      camState.lookAhead.x += (targetLX - camState.lookAhead.x) * leadAlpha;
      camState.lookAhead.z += (targetLZ - camState.lookAhead.z) * leadAlpha;

      // 3. Per-axis frame-rate-independent exponential damping
      //    Horizontal stays tight (12); vertical tracks crisply on jumps, climbs, and falls (14–18)
      const aH = 1 - Math.exp(-12 * dt);
      const vLambda = (player.climbing || player.vel.y < -25) ? 18 : 14; // Responsive vertical follow across jumps & falls
      const aV = 1 - Math.exp(-vLambda * dt);
      camState.focus.x += ((camState.anchor.x + camState.lookAhead.x) - camState.focus.x) * aH;
      camState.focus.z += ((camState.anchor.z + camState.lookAhead.z) - camState.focus.z) * aH;
      camState.focus.y += (camState.anchor.y - camState.focus.y) * aV;

      const zoomAlpha = 1 - Math.exp(-10 * dt);
      camState.dist += (camState.targetDist - camState.dist) * zoomAlpha;

      // 4. Spherical offset from zero-lag mouse yaw/pitch (no input lag on rotation!)
      const cosP = Math.cos(camState.pitch);
      const dx = Math.sin(camState.yaw) * cosP;
      const dy = Math.sin(camState.pitch);
      const dz = Math.cos(camState.yaw) * cosP;

      // 5. Spring-arm collision avoidance (ignore vanished tiles & tiny ladder rungs so thin parts don't spasm zoom)
      let hitDist = camState.dist;
      const ox = camState.focus.x, oy = camState.focus.y, oz = camState.focus.z;
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.active === false) continue;
        if (p.h <= 1.5 && Math.min(p.w, p.d) <= 2.5) continue;
        const t = rayHitAABB(ox, oy, oz, dx, dy, dz, hitDist, p, 0.72);
        if (t < hitDist) hitDist = t;
      }
      hitDist = Math.max(3.6, hitDist);

      // Asymmetric collision return: fast pull-in (~0.05s), slow smooth ease-out (~0.4s)
      const colLambda = hitDist < camState.collisionDist ? 38 : 5.5;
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
      camera.lookAt(camState.focus);
    }

