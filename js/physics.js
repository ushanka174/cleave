// Classic Roblox R6 physics (gravity -196.2, jump 50, WalkSpeed 16), climbing, and AutoJump
    const RADIUS = 1.0, HEIGHT = 5.1, GRAVITY = -196.2, JUMP_VEL = 50;

    function getPlatformSurfaceY(p, x, z) {
      if (p.tiltX || p.tiltZ) {
        const lx = x - p.x;
        const lz = z - p.z;
        return p.maxY + lx * Math.sin(p.tiltZ || 0) - lz * Math.sin(p.tiltX || 0);
      }
      return p.maxY;
    }

    function stepEntityPhysics(ent, dt) {
      ent.vel.y += GRAVITY * dt;
      const prevY = ent.pos.y;
      ent.pos.x += ent.vel.x * dt;
      ent.pos.y += ent.vel.y * dt;
      ent.pos.z += ent.vel.z * dt;
      const wasG = ent.grounded;
      ent.grounded = false;

      // Pass 1: Vertical resolution (landing, tilted wobbly plates, and ceiling head-bonks)
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.active === false) continue;
        if (ent.pos.x + RADIUS <= p.minX || ent.pos.x - RADIUS >= p.maxX ||
            ent.pos.z + RADIUS <= p.minZ || ent.pos.z - RADIUS >= p.maxZ) continue;

        const surfY = getPlatformSurfaceY(p, ent.pos.x, ent.pos.z);

        // Landing / staying grounded on flat or tilted moving plates
        if (ent.vel.y <= 0 && prevY >= surfY - 1.35 && ent.pos.y <= surfY + (wasG && p.isWobblyPlate ? 0.55 : 0)) {
          ent.pos.y = surfY;
          if (!wasG && ent.vel.y < -28) {
            const imp = Math.min(1, Math.abs(ent.vel.y) / 90);
            ent.squash = 1 - 0.24 * imp;
            ent.landDip = 0.35 * imp;
            if (ent === player) AudioFX.land();
          }
          ent.vel.y = 0;
          ent.grounded = true;
        }
        // Ceiling head-bonk (stops upward jumps cleanly instead of shoving player sideways)
        else if (ent.vel.y > 0 && prevY + HEIGHT <= p.minY + 1.15 && ent.pos.y + HEIGHT >= p.minY) {
          ent.pos.y = p.minY - HEIGHT;
          ent.vel.y = 0;
        }
        // If a disappearing tile respawns while player feet are near its top, gently pop onto it
        else if (p.isDisappearTile && ent.pos.y >= surfY - 1.5 && ent.pos.y < surfY) {
          ent.pos.y = surfY;
          if (ent.vel.y < 0) ent.vel.y = 0;
          ent.grounded = true;
        }
      }

      // Pass 2: Horizontal wall pushout (separate pass prevents catching seams on flush floors)
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.active === false) continue;
        if (ent.pos.x + RADIUS <= p.minX || ent.pos.x - RADIUS >= p.maxX ||
            ent.pos.z + RADIUS <= p.minZ || ent.pos.z - RADIUS >= p.maxZ) continue;

        const surfY = getPlatformSurfaceY(p, ent.pos.x, ent.pos.z);
        // Ignore thin disappearing tiles if the player is still passing through them vertically
        if (p.isDisappearTile && ent.pos.y < surfY - 0.1 && ent.pos.y + HEIGHT > p.minY) continue;

        if (ent.pos.y + 1.05 < surfY && ent.pos.y + HEIGHT > p.minY + 0.1) {
          const dL = Math.abs((ent.pos.x + RADIUS) - p.minX);
          const dR = Math.abs(p.maxX - (ent.pos.x - RADIUS));
          const dB = Math.abs((ent.pos.z + RADIUS) - p.minZ);
          const dF = Math.abs(p.maxZ - (ent.pos.z - RADIUS));
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) ent.pos.x = p.minX - RADIUS;
          else if (m === dR) ent.pos.x = p.maxX + RADIUS;
          else if (m === dB) ent.pos.z = p.minZ - RADIUS;
          else ent.pos.z = p.maxZ + RADIUS;

          // Classic Roblox AutoJump: when walking directly into a jumpable obstacle (1.0..6.0 studs above feet)
          if (ent === player && !ent.climbing && wasG) {
            const autoJumpActive = (player.autoJumpMode === 'on') ||
              (player.autoJumpMode === 'auto' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
            const obsHeight = surfY - ent.pos.y;
            if (autoJumpActive && obsHeight > 1.0 && obsHeight <= 6.0 && Math.hypot(ent.vel.x, ent.vel.z) > 2.5) {
              ent.jumpBuffer = Math.max(ent.jumpBuffer, 0.14);
            }
          }
        }
      }
    }


    // ---------------- Player Update ----------------
    function updatePlayer(dt) {
      if (player.alive === false) {
        AudioFX.setFootsteps(false, false);
        AudioFX.setClimbing(false);
        return;
      }

      if (player.frozen && !(typeof NetClient !== 'undefined' && NetClient.user && NetClient.user.isAdmin)) {
        player.vel.set(0, 0, 0);
        player.lungeVelX = 0;
        player.lungeVelZ = 0;
        AudioFX.setFootsteps(false, false);
        AudioFX.setClimbing(false);
        animateEntityRig(player, playerRig, dt);
        return;
      }

      let fwd = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
      let strafe = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
      if (Math.hypot(touch.joyX, touch.joyY) > 0.01) { strafe += touch.joyX; fwd -= touch.joyY; }
      const sprinting = Boolean(player.sprinting) && !player.flying && !player.climbing;
      const mag = Math.min(1, Math.hypot(fwd, strafe));

      let moveX = 0, moveZ = 0;
      if (mag > 0.05) {
        if (player.emote === 'wave' || player.emote === 'dance') { player.emote = null; updateEmoteButtons(); }
        const len = Math.hypot(fwd, strafe);
        const f = (fwd / len) * mag, s = (strafe / len) * mag;
        // Move strictly relative to camera yaw on the horizontal XZ plane (never pitch)
        const cFX = -Math.sin(camState.yaw), cFZ = -Math.cos(camState.yaw);
        const cRX = Math.cos(camState.yaw), cRZ = -Math.sin(camState.yaw);
        moveX = cFX * f + cRX * s;
        moveZ = cFZ * f + cRZ * s;
        const mLen = Math.hypot(moveX, moveZ);
        if (mLen > 0.0001) { moveX /= mLen; moveZ /= mLen; }
        if (!player.shiftLock) player.targetYaw = Math.atan2(moveX, moveZ);
      }
      if (player.shiftLock && !player.climbing && !player.frozen) {
        player.targetYaw = camState.yaw + Math.PI;
      }

      // Decay lunge / knockback impulse smoothly
      const lungeDecay = Math.exp(-7.5 * dt);
      player.lungeVelX *= lungeDecay;
      player.lungeVelZ *= lungeDecay;
      if (Math.hypot(player.lungeVelX, player.lungeVelZ) < 0.2) {
        player.lungeVelX = 0; player.lungeVelZ = 0;
      }

      // Constant responsive movement speed regardless of joystick travel distance, direction, or camera angle
      const baseSpd = player.walkSpeed || 16;
      const spd = sprinting ? baseSpd * 1.55 : baseSpd;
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
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * Math.min(1, (player.shiftLock ? 24 : 14) * dt);
      const tb = THREE.MathUtils.clamp(-diff * 0.28, -0.22, 0.22) * Math.min(1, Math.hypot(player.vel.x, player.vel.z) / 10);
      player.turnBank += (tb - player.turnBank) * Math.min(1, 10 * dt);

      player.attackCooldown = Math.max(0, player.attackCooldown - dt);

      // Passive HP regeneration after 3s out of combat (Solo mode only; server drives PvP regen)
      const nowS = performance.now() * 0.001;
      if (!(typeof NetClient !== 'undefined' && NetClient.connected) && player.hp < player.maxHp && nowS - player.lastHurtTime > 3.0) {
        player.hp = Math.min(player.maxHp, player.hp + 8 * dt);
        const rounded = Math.ceil(player.hp);
        if (rounded !== player.lastHudHp) {
          player.lastHudHp = rounded;
          updateHpHud();
        }
      }

      // True 3D camera-relative Fly (like classic Roblox admin fly)
      if (player.flying) {
        const downHeld = keys['ShiftLeft'] || keys['ShiftRight'] || keys['ControlLeft'] || keys['ControlRight'] || keys['KeyC'];
        const lift = (keys['Space'] ? 1 : 0) - (downHeld ? 1 : 0);
        const flySpd = player.flySpeed || 56;

        // Full 3D camera forward vector (positive pitch = camera above looking down)
        const cosP = Math.cos(camState.pitch);
        const lookX = -Math.sin(camState.yaw) * cosP;
        const lookY = -Math.sin(camState.pitch);
        const lookZ = -Math.cos(camState.yaw) * cosP;
        const rightX = Math.cos(camState.yaw);
        const rightZ = -Math.sin(camState.yaw);

        let tx = lookX * fwd + rightX * strafe;
        let ty = lookY * fwd + lift;
        let tz = lookZ * fwd + rightZ * strafe;
        const tLen = Math.hypot(tx, ty, tz);
        if (tLen > 0.001) {
          const scale = flySpd / tLen;
          tx *= scale; ty *= scale; tz *= scale;
        }

        // Smooth acceleration & glide deceleration
        const accelLambda = tLen > 0.05 ? 11.5 : 8.5;
        const alpha = 1 - Math.exp(-accelLambda * dt);
        player.vel.x += (tx - player.vel.x) * alpha;
        player.vel.y += (ty - player.vel.y) * alpha;
        player.vel.z += (tz - player.vel.z) * alpha;
        if (Math.hypot(player.vel.x, player.vel.y, player.vel.z) < 0.15 && tLen < 0.05) {
          player.vel.set(0, 0, 0);
        }

        // Face movement direction horizontally (or camera look direction while hovering)
        const hFly = Math.hypot(player.vel.x, player.vel.z);
        if (hFly > 1.5) {
          player.targetYaw = Math.atan2(player.vel.x, player.vel.z);
        } else if (mag > 0.05) {
          player.targetYaw = Math.atan2(lookX, lookZ);
        }
        const targetPitch = Math.max(-0.85, Math.min(0.85, (hFly / flySpd) * 0.95));
        player.flyPitch = (player.flyPitch || 0) + (targetPitch - (player.flyPitch || 0)) * Math.min(1, 10 * dt);

        player.grounded = false;
        player.climbing = false;
        player.jumpBuffer = 0;
        player.coyoteTimer = 0;
        player.lungeVelX = 0;
        player.lungeVelZ = 0;
        player.pos.x = Math.max(-380, Math.min(380, player.pos.x + player.vel.x * dt));
        player.pos.y = Math.max(-240, Math.min(380, player.pos.y + player.vel.y * dt));
        player.pos.z = Math.max(-380, Math.min(380, player.pos.z + player.vel.z * dt));
      } else {
        player.flyPitch = (player.flyPitch || 0) * Math.max(0, 1 - 12 * dt);
        if (player.grounded) player.coyoteTimer = 0.12;
        else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
        if (player.jumpBuffer > 0) player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
        if (player.ladderCooldown > 0) player.ladderCooldown = Math.max(0, player.ladderCooldown - dt);

        if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
          if (player.climbing) {
            player.climbing = false;
            player.ladderCooldown = 0.25;
          }
          player.vel.y = player.jumpPower || JUMP_VEL;
          player.grounded = false;
          player.coyoteTimer = 0;
          player.jumpBuffer = 0;
          player.squash = 1.2;
          AudioFX.jump();
        }

        // Detect proximity to any Cleave vertical ladder stack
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
          if (!player.climbing) {
            player.lungeVelX = 0;
            player.lungeVelZ = 0;
          }
          player.climbing = true;
          player.grounded = false;
          player.coyoteTimer = 0.12;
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

        if (player.climbing && nearLadder) {
          player.pos.x += player.vel.x * dt * 0.35;
          player.pos.z += player.vel.z * dt * 0.35;
          player.pos.y += player.vel.y * dt;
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
      }

      // Void boundary handling (God Mode bounces safely; online defers KO to server)
      if (player.pos.y < voidY) {
        if (player.godMode) {
          player.pos.copy(ARENA_SPAWN);
          player.vel.set(0, 0, 0);
          if (typeof NetClient !== 'undefined' && NetClient.connected) NetClient.sendRespawn();
        } else if (typeof NetClient !== 'undefined' && NetClient.connected) {
          if (!player.voidReported) {
            player.voidReported = true;
            NetClient.sendStateNow();
          }
        } else {
          showToast('Fell off the Heights!');
          respawnPlayer(true);
        }
      } else {
        player.voidReported = false;
      }

      const hSpd = Math.hypot(player.vel.x, player.vel.z);
      const isMovingClimb = player.climbing && Math.abs(player.vel.y) > 0.8;
      AudioFX.setFootsteps(!player.flying && !player.climbing && player.grounded && hSpd > 1.8, sprinting);
      AudioFX.setClimbing(isMovingClimb);
      animateEntityRig(player, playerRig, dt);
    }
