// ---------------- Combat: sword hit detection, training dummy, damage numbers ----------------
// Loaded after physics.js and before main.js. Uses globals from world.js, rig.js, audio.js, camera.js.

const COMBAT = {
  // Impact frames, in seconds into each swing. These match the spark frames in rig.js
  // (slash sparks at 39% of 0.32 s, lunge sparks at 30% of 0.38 s).
  SLASH_HIT_T: 0.39 * 0.32,
  LUNGE_HIT_T: 0.30 * 0.38,
  // reach: centre-to-centre distance in studs; arcCos: cosine of the half-angle of the swing arc
  SLASH: { reach: 5.0, arcCos: Math.cos(Math.PI * 0.42), damage: 12 },
  LUNGE: { reach: 7.0, arcCos: Math.cos(Math.PI * 0.30), damage: 22 },
  DUMMY_MAX_HP: 100,
  DUMMY_RESPAWN_S: 3.0,
  DUMMY_KNOCK: 5.5,
  DUMMY_OFFSET: new THREE.Vector3(0, 0, 4)  // in front of the spawn point
};

const dummies = [];

function createTrainingDummy() {
  const base = ARENA_SPAWN.clone().add(COMBAT.DUMMY_OFFSET);
  const look = Object.assign({}, LOOKS[0], {
    torso: 0x8a8f98, leftArm: 0x8a8f98, rightArm: 0x8a8f98, leftLeg: 0x4b5563, rightLeg: 0x4b5563
  });
  const rig = createR6RigInstance(look);
  rig.swordPivot.visible = false;
  scene.add(rig.root);

  const d = {
    base, pos: base.clone(), vel: new THREE.Vector3(), knock: new THREE.Vector3(),
    rig, hp: COMBAT.DUMMY_MAX_HP, maxHp: COMBAT.DUMMY_MAX_HP,
    downTimer: 0, fall: 0,
    yaw: Math.PI, // faces the player at spawn
    // Fields read by animateEntityRig(); the dummy never attacks or climbs
    animTime: 0, attackType: null, attackTimer: 0, comboStep: 0, emote: null, emoteTimer: 0,
    swingVfxFired: false, sparkVfxFired: false, swordEquipped: false, grounded: true, climbing: false,
    climbPhase: 0, walkPhase: 0, turnBank: 0, squash: 1, landDip: 0, hitFlash: 0
  };
  dummies.push(d);
  return d;
}

function resetDummy(d) {
  d.hp = d.maxHp;
  d.downTimer = 0;
  d.fall = 0;
  d.pos.copy(d.base);
  d.knock.set(0, 0, 0);
  d.rig.root.rotation.x = 0;
}

function updateDummies(dt) {
  for (const d of dummies) {
    if (d.hp <= 0) {
      d.downTimer += dt;
      d.fall = Math.min(1, d.downTimer / 0.35);
      if (d.downTimer >= COMBAT.DUMMY_RESPAWN_S) resetDummy(d);
    }
    // Knockback slides the dummy along the deck with platform clamping
    d.pos.addScaledVector(d.knock, dt);
    d.knock.multiplyScalar(Math.max(0, 1 - 8 * dt));
    // Keep dummy inside spawn deck radius so it never floats into the void
    const offX = d.pos.x - d.base.x;
    const offZ = d.pos.z - d.base.z;
    const maxR = 24;
    const dist = Math.hypot(offX, offZ);
    if (dist > maxR) {
      d.pos.x = d.base.x + (offX / dist) * maxR;
      d.pos.z = d.base.z + (offZ / dist) * maxR;
      d.knock.set(0, 0, 0);
    }
    d.pos.y = d.base.y;
    animateEntityRig(d, d.rig, dt);
    // animateEntityRig owns position, yaw and scale; the fall tilt is layered on top
    d.rig.root.rotation.x = -(Math.PI / 2) * 0.9 * d.fall;
  }
}

function spawnDamageNumber(worldPos, text, crit) {
  const host = document.getElementById('damageNumbers');
  if (!host || !camera) return;
  camera.updateMatrixWorld();
  const v = worldPos.clone().project(camera);
  if (v.z > 1 || v.z < -1) return; // behind the camera
  const el = document.createElement('div');
  el.className = 'dmg-num' + (crit ? ' crit' : '');
  el.textContent = text;
  el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
  el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
  host.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

function applyDummyDamage(d, dmg, crit, fx, fz) {
  d.hp = Math.max(0, d.hp - dmg);
  d.hitFlash = 0.14;
  const kb = crit ? COMBAT.DUMMY_KNOCK * 1.6 : COMBAT.DUMMY_KNOCK;
  d.knock.set(fx * kb, 0, fz * kb);
  const head = d.pos.clone().add(new THREE.Vector3(0, 4.5, 0));
  spawnDamageNumber(head, '-' + dmg, crit);
  if (d.hp <= 0) {
    d.downTimer = 0;
    spawnDamageNumber(head.clone().add(new THREE.Vector3(0, 1.2, 0)), 'KO', true);
  }
  camState.trauma = Math.min(0.25, (camState.trauma || 0) + (crit ? 0.12 : 0.05));
}

// Checks every living dummy against the swing's arc. Returns how many were hit.
function resolvePlayerSwordHit(kind) {
  const spec = kind === 'lunge' ? COMBAT.LUNGE : COMBAT.SLASH;
  // Same forward convention as the lunge impulse in main.js
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  let landed = 0;
  for (const d of dummies) {
    if (d.hp <= 0) continue;
    const dx = d.pos.x - player.pos.x, dz = d.pos.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01 || dist > spec.reach) continue;
    if (Math.abs(d.pos.y - player.pos.y) > 4) continue;
    if ((dx * fx + dz * fz) / dist < spec.arcCos) continue;
    applyDummyDamage(d, spec.damage, kind === 'lunge', fx, fz);
    landed++;
  }
  if (landed) AudioFX.hit();
  return landed;
}
