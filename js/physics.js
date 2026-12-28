// Classic Roblox R6 physics (gravity -196.2, jump 50, WalkSpeed 16), climbing, and AutoJump
    // ---------------- Physics Helper (shared for Player & AI Bots) ----------------
    const RADIUS = 1.0, HEIGHT = 5.1, GRAVITY = -196.2, JUMP_VEL = 50;
    function stepEntityPhysics(ent, dt) {
      ent.vel.y += GRAVITY * dt;
      const prevY = ent.pos.y;
      ent.pos.x += ent.vel.x * dt;
      ent.pos.y += ent.vel.y * dt;
      ent.pos.z += ent.vel.z * dt;
      const wasG = ent.grounded;
      ent.grounded = false;

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.active === false) continue;
        if (ent.pos.x + RADIUS <= p.minX || ent.pos.x - RADIUS >= p.maxX ||
            ent.pos.z + RADIUS <= p.minZ || ent.pos.z - RADIUS >= p.maxZ) continue;
        if (ent.vel.y <= 0 && prevY >= p.maxY - 1.1 && ent.pos.y <= p.maxY) {
          ent.pos.y = p.maxY;
          if (!wasG && ent.vel.y < -28) {
            const imp = Math.min(1, Math.abs(ent.vel.y)/90);
            ent.squash = 1 - 0.24 * imp;
            ent.landDip = 0.35 * imp;
            if (ent === player) AudioFX.land();
          }
          ent.vel.y = 0;
          ent.grounded = true;
        } else if (ent.pos.y + 1.05 < p.maxY && ent.pos.y + HEIGHT > p.minY) {
          const dL = Math.abs((ent.pos.x + RADIUS) - p.minX);
          const dR = Math.abs(p.maxX - (ent.pos.x - RADIUS));
          const dB = Math.abs((ent.pos.z + RADIUS) - p.minZ);
          const dF = Math.abs(p.maxZ - (ent.pos.z - RADIUS));
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) ent.pos.x = p.minX - RADIUS;
          else if (m === dR) ent.pos.x = p.maxX + RADIUS;
          else if (m === dB) ent.pos.z = p.minZ - RADIUS;
          else ent.pos.z = p.maxZ + RADIUS;

          // Classic Roblox AutoJump: when walking directly into a jumpable obstacle (1.0..7.5 studs above feet)
          if (ent === player && !ent.climbing && wasG) {
            const autoJumpActive = (player.autoJumpMode === 'on') ||
              (player.autoJumpMode === 'auto' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
            const obsHeight = p.maxY - ent.pos.y;
            if (autoJumpActive && obsHeight > 1.0 && obsHeight <= 6.0 && Math.hypot(ent.vel.x, ent.vel.z) > 2.5) {
              ent.jumpBuffer = Math.max(ent.jumpBuffer, 0.14);
            }
          }
        }
      }
    }


    // ---------------- Player Update ----------------
    function updatePlayer(dt) {
      let fwd = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
      let strafe = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
      if (Math.hypot(touch.joyX, touch.joyY) > 0.01) { strafe += touch.joyX; fwd -= touch.joyY; }
      const sprinting = false; // Default Roblox R6 speed only (WalkSpeed = 16)
      const mag = Math.min(1, Math.hypot(fwd, strafe));

      let moveX = 0, moveZ = 0;
      if (mag > 0.05) {
        if (player.emote === 'wave' || player.emote === 'dance') { player.emote = null; updateEmoteButtons(); }
        const len = Math.hypot(fwd, strafe);
        const f = (fwd/len)*mag, s = (strafe/len)*mag;
        // Move strictly relative to camera yaw on the horizontal XZ plane (never pitch)
        const cFX = -Math.sin(camState.yaw), cFZ = -Math.cos(camState.yaw);
        const cRX = Math.cos(camState.yaw), cRZ = -Math.sin(camState.yaw);
        moveX = cFX * f + cRX * s;
        moveZ = cFZ * f + cRZ * s;
        const mLen = Math.hypot(moveX, moveZ);
        if (mLen > 0.0001) { moveX /= mLen; moveZ /= mLen; }
        player.targetYaw = Math.atan2(moveX, moveZ);
      }

      // Decay lunge dash impulse smoothly (survives holding WASD instead of getting overwritten!)
      const lungeDecay = Math.exp(-7.5 * dt);
      player.lungeVelX *= lungeDecay;
      player.lungeVelZ *= lungeDecay;
      if (Math.hypot(player.lungeVelX, player.lungeVelZ) < 0.2) {
        player.lungeVelX = 0; player.lungeVelZ = 0;
      }

      // Classic Roblox R6 instant responsive movement at exact WalkSpeed = 16 studs/sec + lunge impulse
      const spd = player.walkSpeed || 16;
      if (mag > 0.05) {
        player.vel.x = moveX * spd + player.lungeVelX;
        player.vel.z = moveZ * spd + player.lungeVelZ;
      } else {
        const stopRate = player.grounded ? 28 : 10;
        const baseVx = player.vel.x - player.lungeVelX;
        const baseVz = player.vel.z - player.lungeVelZ;
        let nx = baseVx * Math.max(0, 1 - stopRate * dt);
        let nz = baseVz * Math.max(0, 1 - stopRate * dt);
        if (Math.hypot(nx, nz) < 0.15) { nx = 0; nz = 0; }
        player.vel.x = nx + player.lungeVelX;
        player.vel.z = nz + player.lungeVelZ;
      }

      let diff = player.targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI*2;
      while (diff < -Math.PI) diff += Math.PI*2;
      player.yaw += diff * Math.min(1, 14*dt);
      const tb = THREE.MathUtils.clamp(-diff*0.28, -0.22, 0.22) * Math.min(1, Math.hypot(player.vel.x, player.vel.z)/10);
      player.turnBank += (tb - player.turnBank) * Math.min(1, 10*dt);

      if (player.grounded) player.coyoteTimer = 0.12;
      else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      if (player.jumpBuffer > 0) player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
      if (player.ladderCooldown > 0) player.ladderCooldown = Math.max(0, player.ladderCooldown - dt);
      if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
        if (player.flying) {
        const flyVert = (keys['Space'] ? 1 : 0) - ((keys['ShiftLeft'] || keys['ShiftRight'] || keys['ControlLeft']) ? 1 : 0);
        const flySpd = Math.max(24, (player.walkSpeed || 16) * 1.6);
        player.grounded = false;
        player.climbing = false;
        player.vel.y = flyVert * flySpd;
        player.pos.x += player.vel.x * dt * 1.35;
        player.pos.z += player.vel.z * dt * 1.35;
        player.pos.y += player.vel.y * dt;
      } else if (player.climbing) {
          player.climbing = false;
          player.ladderCooldown = 0.25;
        }
        player.vel.y = JUMP_VEL; player.grounded = false; player.coyoteTimer = 0; player.jumpBuffer = 0;
        player.squash = 1.2; AudioFX.jump();
      }

      player.attackCooldown = Math.max(0, player.attackCooldown - dt);

      // Passive HP regeneration after 3s out of combat
      const nowS = performance.now() * 0.001;
      if (!(typeof NetClient !== 'undefined' && NetClient.connected) && player.hp < player.maxHp && nowS - player.lastHurtTime > 3.0) {
        player.hp = Math.min(player.maxHp, player.hp + 8 * dt);
        const rounded = Math.ceil(player.hp);
        if (rounded !== player.lastHudHp) {
          player.lastHudHp = rounded;
          updateHpHud();
        }
      }

      // Detect proximity to any SFOTH vertical ladder stack (e.g., 39-rung yellow tower ladder)
      let nearLadder = null;
      const LADDER_PAD = 1.65;
      for (let i = 0; i < ladders.length; i++) {
        const l = ladders[i];
        if (player.pos.x >= l.minX - LADDER_PAD && player.pos.x <= l.maxX + LADDER_PAD &&
            player.pos.z >= l.minZ - LADDER_PAD && player.pos.z <= l.maxZ + LADDER_PAD &&
            player.pos.y + HEIGHT > l.minY && player.pos.y <= l.maxY + 1.2) {
          nearLadder = l;
          break;
        }
      }

      if (nearLadder && player.ladderCooldown <= 0 && (mag > 0.08 || player.climbing)) {
        player.climbing = true;
        player.grounded = false;
        player.coyoteTimer = 0.12;
        // Classic Roblox ladder climbing speed = 70% of WalkSpeed (16 * 0.7 = 11.2 studs/sec)
        const CLIMB_SPD = 11.2;
        player.vel.y = (fwd > 0.1 || (touch.joyY < -0.15)) ? CLIMB_SPD : (fwd < -0.1 || touch.joyY > 0.15) ? -CLIMB_SPD : 0;
        // Step smoothly off the top of the ladder onto the deck
        if (player.vel.y > 0 && player.pos.y >= nearLadder.maxY - 0.5) {
          player.pos.y = nearLadder.maxY + 0.5;
          player.climbing = false;
          player.vel.y = 18;
        }
      } else {
        player.climbing = false;
      }

      if (player.flying) {
        const flyVert = (keys['Space'] ? 1 : 0) - ((keys['ShiftLeft'] || keys['ShiftRight'] || keys['ControlLeft']) ? 1 : 0);
        const flySpd = Math.max(24, (player.walkSpeed || 16) * 1.6);
        player.grounded = false;
        player.climbing = false;
        player.vel.y = flyVert * flySpd;
        player.pos.x += player.vel.x * dt * 1.35;
        player.pos.z += player.vel.z * dt * 1.35;
        player.pos.y += player.vel.y * dt;
      } else if (player.climbing) {
        player.pos.x += player.vel.x * dt * 0.35;
        player.pos.z += player.vel.z * dt * 0.35;
        player.pos.y += player.vel.y * dt;
        // Resolve solid wall collisions while climbing (skip tiny rung blocks) so you never clip inside walls!
        for (let i = 0; i < platforms.length; i++) {
          const p = platforms[i];
          if (p.active === false) continue;
          if (p.h <= 1.5 && Math.min(p.w, p.d) <= 2.5) continue;
          if (player.pos.x + RADIUS <= p.minX || player.pos.x - RADIUS >= p.maxX ||
              player.pos.z + RADIUS <= p.minZ || player.pos.z - RADIUS >= p.maxZ) continue;
          if (player.pos.y + 1.05 < p.maxY && player.pos.y + HEIGHT > p.minY) {
            const dL = Math.abs((player.pos.x + RADIUS) - p.minX);
            const dR = Math.abs(p.maxX - (player.pos.x - RADIUS));
            const dB = Math.abs((player.pos.z + RADIUS) - p.minZ);
            const dF = Math.abs(p.maxZ - (player.pos.z - RADIUS));
            const m = Math.min(dL, dR, dB, dF);
            if (m === dL) player.pos.x = p.minX - RADIUS;
            else if (m === dR) player.pos.x = p.maxX + RADIUS;
            else if (m === dB) player.pos.z = p.minZ - RADIUS;
            else player.pos.z = p.maxZ + RADIUS;
          } else if (player.vel.y <= 0 && player.pos.y <= p.maxY && player.pos.y >= p.maxY - 1.1) {
            player.pos.y = p.maxY;
            player.vel.y = 0;
            player.climbing = false;
            player.grounded = true;
          }
        }
        if (player.pos.y < nearLadder.minY - 1.2 && player.vel.y < 0) {
          player.climbing = false;
        }
      } else {
        stepEntityPhysics(player, dt);
      }

      if (player.pos.y < voidY) { showToast('Fell off the Heights!'); respawnPlayer(true); }

      const hSpd = Math.hypot(player.vel.x, player.vel.z);
      const isMovingClimb = player.climbing && Math.abs(player.vel.y) > 0.8;
      AudioFX.setFootsteps(!player.climbing && player.grounded && hSpd > 1.8, sprinting);
      AudioFX.setClimbing(isMovingClimb);
      animateEntityRig(player, playerRig, dt);

      // Sword hit detection: resolved once per swing on its impact frame
      if (player.attackType && !player.attackHitDone) {
        const hitT = player.attackType === 'lunge' ? COMBAT.LUNGE_HIT_T : COMBAT.SLASH_HIT_T;
        if (player.attackTimer >= hitT) {
          player.attackHitDone = true;
          resolvePlayerSwordHit(player.attackType);
        }
      }
    }

