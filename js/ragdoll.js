// Zero-dependency Verlet particle-and-constraint R6 death ragdoll system
// Reuses the exact player `sharedR6Parts`, `sharedFaceGeo`, hats, and back accessories,
// plus world `platforms` + `getPlatformSurfaceY()` so corpses bounce, tumble, and fall off ledges.

const _ragdolls = [];
const MAX_RAGDOLLS = 8;
const RAGDOLL_GRAVITY = -165;
const RAGDOLL_LIFETIME = 7.0;
const RAGDOLL_FADE_START = 5.6;

function _ragMakeLimbFromShared(partName, colorHex) {
  const mat = new THREE.MeshStandardMaterial({
    color: typeof colorHex === 'string' ? new THREE.Color(colorHex) : colorHex,
    roughness: 0.45,
    metalness: 0.07,
    side: THREE.DoubleSide
  });

  // Clone the exact player R6 geometry and center it around its geometric bounding-box center
  let geo;
  const center = new THREE.Vector3();
  if (typeof sharedR6Parts !== 'undefined' && sharedR6Parts && sharedR6Parts[partName]) {
    geo = sharedR6Parts[partName].clone();
    geo.computeBoundingBox();
    geo.boundingBox.getCenter(center);
    geo.translate(-center.x, -center.y, -center.z);
  } else {
    geo = partName === 'Torso_00'
      ? new THREE.BoxGeometry(2.0, 2.0, 1.0)
      : (partName === 'Head_01'
          ? new THREE.CylinderGeometry(0.62, 0.62, 1.2, 14)
          : new THREE.BoxGeometry(1.0, 2.0, 1.0));
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, mat, geo, center };
}

function _ragMountFace(headPart) {
  if (typeof sharedFaceGeo === 'undefined' || typeof getFaceTexture !== 'function') return null;
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture('ko'),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    roughness: 0.52,
    metalness: 0.02,
    side: THREE.FrontSide
  });
  const fm = new THREE.Mesh(sharedFaceGeo, faceMat);
  // Align decal from head pivot [0,2,0] to the centered head mesh
  fm.position.set(-headPart.center.x, 2.0 - headPart.center.y, -headPart.center.z);
  fm.renderOrder = 1;
  headPart.mesh.add(fm);
  return faceMat;
}

function _ragOrientLimb(mesh, pA, pB, upVec) {
  mesh.position.set(
    (pA.x + pB.x) * 0.5,
    (pA.y + pB.y) * 0.5,
    (pA.z + pB.z) * 0.5
  );
  const dx = pA.x - pB.x;
  const dy = pA.y - pB.y;
  const dz = pA.z - pB.z;
  const len = Math.hypot(dx, dy, dz);
  if (len > 1e-4) {
    upVec.set(dx / len, dy / len, dz / len);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), upVec);
  }
}

function spawnDeathRagdoll(pos, yaw, skinColors, impulseVec, baseVel) {
  if (typeof scene === 'undefined' || !scene || !pos) return;

  while (_ragdolls.length >= MAX_RAGDOLLS) {
    _disposeRagdoll(_ragdolls.shift());
  }

  const skin = skinColors || {};
  const sy = Math.sin(yaw || 0);
  const cy = Math.cos(yaw || 0);
  const rx = cy;
  const rz = -sy;

  const toWorld = (lx, ly, lz) => ({
    x: pos.x + rx * lx + sy * lz,
    y: pos.y + ly,
    z: pos.z + rz * lx + cy * lz
  });

  const bv = baseVel || { x: 0, y: 0, z: 0 };
  const imp = impulseVec || { x: -sy * 12, y: 18, z: -cy * 12 };

  const makeP = (lx, ly, lz, invMass = 1, radius = 0.48, extraScale = 1) => {
    const w = toWorld(lx, ly, lz);
    const vx = (bv.x * 0.35 + imp.x * extraScale + (Math.random() - 0.5) * 4) * 0.016;
    const vy = (bv.y * 0.25 + imp.y * extraScale + 2 + Math.random() * 4) * 0.016;
    const vz = (bv.z * 0.35 + imp.z * extraScale + (Math.random() - 0.5) * 4) * 0.016;
    return { x: w.x, y: w.y, z: w.z, ox: w.x - vx, oy: w.y - vy, oz: w.z - vz, invMass, radius };
  };

  const p = {
    pelvis:    makeP(0,    2.05, 0,    0.8, 0.55, 1.0),
    chest:     makeP(0,    3.85, 0,    0.8, 0.58, 1.28),
    head:      makeP(0,    4.95, 0,    1.0, 0.62, 1.48),
    lShoulder: makeP(1.15, 3.80, 0,    0.9, 0.42, 1.12),
    rShoulder: makeP(-1.15,3.80, 0,    0.9, 0.42, 1.12),
    lHand:     makeP(1.45, 2.05, 0.15, 1.1, 0.42, 1.55),
    rHand:     makeP(-1.45,2.05, 0.15, 1.1, 0.42, 1.55),
    lHip:      makeP(0.52, 2.00, 0,    0.9, 0.42, 0.92),
    rHip:      makeP(-0.52,2.00, 0,    0.9, 0.42, 0.92),
    lFoot:     makeP(0.52, 0.25, 0,    1.1, 0.42, 0.72),
    rFoot:     makeP(-0.52,0.25, 0,    1.1, 0.42, 0.72)
  };
  const particlesArr = Object.values(p);

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const constraints = [
    // Rigid torso box cage keeps R6 torso blocky while limbs flop naturally
    [p.pelvis, p.chest],
    [p.lShoulder, p.rShoulder],
    [p.lHip, p.rHip],
    [p.lShoulder, p.lHip],
    [p.rShoulder, p.rHip],
    [p.lShoulder, p.rHip],
    [p.rShoulder, p.lHip],
    [p.chest, p.lShoulder],
    [p.chest, p.rShoulder],
    [p.pelvis, p.lHip],
    [p.pelvis, p.rHip],
    [p.chest, p.lHip],
    [p.chest, p.rHip],
    [p.pelvis, p.lShoulder],
    [p.pelvis, p.rShoulder],
    // Neck + head
    [p.chest, p.head],
    [p.lShoulder, p.head, 1.25],
    [p.rShoulder, p.head, 1.25],
    // Arms & legs
    [p.lShoulder, p.lHand],
    [p.rShoulder, p.rHand],
    [p.lHip, p.lFoot],
    [p.rHip, p.rFoot]
  ].map(c => ({ a: c[0], b: c[1], len: dist(c[0], c[1]), maxOnly: Boolean(c[2]), maxLen: c[2] ? dist(c[0], c[1]) * c[2] : 0 }));

  // Build visual rig using the exact player meshes
  const group = new THREE.Group();
  const torsoPart = _ragMakeLimbFromShared('Torso_00',    skin.torso ?? 0xdc2626);
  const headPart  = _ragMakeLimbFromShared('Head_01',     skin.head  ?? 0xfcd5b5);
  const lArmPart  = _ragMakeLimbFromShared('Left Arm_02', skin.leftArm  ?? skin.head ?? 0xfcd5b5);
  const rArmPart  = _ragMakeLimbFromShared('Right Arm_03',skin.rightArm ?? skin.head ?? 0xfcd5b5);
  const lLegPart  = _ragMakeLimbFromShared('Left Leg_04', skin.leftLeg  ?? 0x1e293b);
  const rLegPart  = _ragMakeLimbFromShared('Right Leg_05',skin.rightLeg ?? 0x1e293b);

  const faceMat = _ragMountFace(headPart);

  // Attach exact hat & back accessories aligned to each part's real pivot offset
  const extraMats = [];
  const extraGeos = [];
  const collectGroup = (grp) => {
    if (!grp) return;
    grp.traverse(obj => {
      if (obj.geometry) extraGeos.push(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => extraMats.push(m));
        else extraMats.push(obj.material);
      }
    });
  };
  if (skin.hat && skin.hat !== 'none' && typeof buildHatAccessory === 'function') {
    const hatBuilt = buildHatAccessory(skin.hat);
    if (hatBuilt && hatBuilt.group) {
      hatBuilt.group.position.set(-headPart.center.x, 2.0 - headPart.center.y, -headPart.center.z);
      headPart.mesh.add(hatBuilt.group);
      collectGroup(hatBuilt.group);
    }
  }
  if (skin.back && skin.back !== 'none' && typeof buildBackAccessory === 'function') {
    const backBuilt = buildBackAccessory(skin.back);
    if (backBuilt && backBuilt.group) {
      backBuilt.group.position.set(-torsoPart.center.x, 1.0 - torsoPart.center.y, -torsoPart.center.z);
      torsoPart.mesh.add(backBuilt.group);
      collectGroup(backBuilt.group);
    }
  }

  const parts = [torsoPart, headPart, lArmPart, rArmPart, lLegPart, rLegPart];
  parts.forEach(pt => group.add(pt.mesh));
  scene.add(group);

  _ragdolls.push({
    group,
    parts,
    faceMat,
    extraMats,
    extraGeos,
    p,
    particlesArr,
    constraints,
    life: 0,
    asleep: false,
    stillTime: 0
  });
}

function _disposeRagdoll(r) {
  if (!r) return;
  if (r.group && scene) scene.remove(r.group);
  r.parts.forEach(pt => {
    if (pt.geo) pt.geo.dispose();
    if (pt.mat) pt.mat.dispose();
  });
  if (r.extraGeos) new Set(r.extraGeos).forEach(g => g && g.dispose());
  if (r.extraMats) new Set(r.extraMats).forEach(m => m && m.dispose());
  if (r.faceMat) r.faceMat.dispose();
}

function updateRagdolls(dt) {
  if (_ragdolls.length === 0) return;
  const stepDt = Math.min(dt, 0.033);
  const dtSq = stepDt * stepDt;
  const upVec = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();

  for (let idx = _ragdolls.length - 1; idx >= 0; idx--) {
    const r = _ragdolls[idx];
    r.life += dt;

    if (r.life >= RAGDOLL_LIFETIME) {
      _disposeRagdoll(r);
      _ragdolls.splice(idx, 1);
      continue;
    }

    if (r.life >= RAGDOLL_FADE_START) {
      const a = Math.max(0, 1 - (r.life - RAGDOLL_FADE_START) / (RAGDOLL_LIFETIME - RAGDOLL_FADE_START));
      for (const pt of r.parts) {
        if (!pt.mat.transparent) { pt.mat.transparent = true; pt.mat.needsUpdate = true; }
        pt.mat.opacity = a;
      }
      if (r.faceMat) r.faceMat.opacity = a;
      if (r.extraMats) {
        for (const m of r.extraMats) {
          if (!m.transparent) { m.transparent = true; m.needsUpdate = true; }
          m.opacity = a;
        }
      }
    }

    if (!r.asleep) {
      let maxSpeedSq = 0;

      for (const pt of r.particlesArr) {
        const vx = (pt.x - pt.ox) * 0.985;
        const vy = (pt.y - pt.oy) * 0.985;
        const vz = (pt.z - pt.oz) * 0.985;
        pt.ox = pt.x;
        pt.oy = pt.y;
        pt.oz = pt.z;
        pt.x += vx;
        pt.y += vy + RAGDOLL_GRAVITY * dtSq;
        pt.z += vz;
        const spSq = vx * vx + vy * vy + vz * vz;
        if (spSq > maxSpeedSq) maxSpeedSq = spSq;
      }

      const hasPlatforms = typeof platforms !== 'undefined' && Array.isArray(platforms);
      for (let iter = 0; iter < 5; iter++) {
        for (const c of r.constraints) {
          const dx = c.b.x - c.a.x;
          const dy = c.b.y - c.a.y;
          const dz = c.b.z - c.a.z;
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          if (c.maxOnly && d <= c.maxLen && d >= c.len * 0.72) continue;
          const target = c.maxOnly ? (d > c.maxLen ? c.maxLen : c.len * 0.72) : c.len;
          const wSum = c.a.invMass + c.b.invMass;
          if (wSum <= 0) continue;
          const diff = (d - target) / (d * wSum);
          const ox = dx * diff, oy = dy * diff, oz = dz * diff;
          c.a.x += ox * c.a.invMass; c.a.y += oy * c.a.invMass; c.a.z += oz * c.a.invMass;
          c.b.x -= ox * c.b.invMass; c.b.y -= oy * c.b.invMass; c.b.z -= oz * c.b.invMass;
        }

        if (hasPlatforms) {
          for (const pt of r.particlesArr) {
            for (let i = 0; i < platforms.length; i++) {
              const pl = platforms[i];
              if (pl.active === false) continue;
              if (pt.x + pt.radius <= pl.minX || pt.x - pt.radius >= pl.maxX ||
                  pt.z + pt.radius <= pl.minZ || pt.z - pt.radius >= pl.maxZ) continue;
              const surfY = typeof getPlatformSurfaceY === 'function' ? getPlatformSurfaceY(pl, pt.x, pt.z) : pl.maxY;
              const floorY = surfY + pt.radius;
              if (pt.y < floorY && pt.oy >= floorY - 2.6) {
                const vx = pt.x - pt.ox;
                const vy = pt.y - pt.oy;
                const vz = pt.z - pt.oz;
                pt.y = floorY;
                pt.oy = pt.y + (Math.abs(vy) > 0.08 ? vy * 0.28 : 0);
                pt.ox = pt.x - vx * 0.74;
                pt.oz = pt.z - vz * 0.74;
              }
            }
          }
        }
      }

      if (maxSpeedSq < 0.0005 && r.life > 0.8) {
        r.stillTime += dt;
        if (r.stillTime > 0.65) r.asleep = true;
      } else {
        r.stillTime = 0;
      }

      const { pelvis, chest, head, lShoulder, rShoulder, lHand, rHand, lHip, rHip, lFoot, rFoot } = r.p;

      // Align torso orientation from shoulder & spine vectors
      const torsoMesh = r.parts[0].mesh;
      torsoMesh.position.set(
        (pelvis.x + chest.x) * 0.5,
        (pelvis.y + chest.y) * 0.5,
        (pelvis.z + chest.z) * 0.5
      );
      yAxis.set(chest.x - pelvis.x, chest.y - pelvis.y, chest.z - pelvis.z).normalize();
      xAxis.set(lShoulder.x - rShoulder.x, lShoulder.y - rShoulder.y, lShoulder.z - rShoulder.z).normalize();
      zAxis.crossVectors(xAxis, yAxis).normalize();
      xAxis.crossVectors(yAxis, zAxis).normalize();
      basisMat.makeBasis(xAxis, yAxis, zAxis);
      torsoMesh.quaternion.setFromRotationMatrix(basisMat);

      // Head keeps the exact torso forward orientation mixed softly onto the neck axis so hats/faces never spin sideways
      const headMesh = r.parts[1].mesh;
      headMesh.position.set(
        (head.x + chest.x) * 0.5,
        (head.y + chest.y) * 0.5,
        (head.z + chest.z) * 0.5
      );
      yAxis.set(head.x - chest.x, head.y - chest.y, head.z - chest.z).normalize();
      zAxis.crossVectors(xAxis, yAxis).normalize();
      xAxis.crossVectors(yAxis, zAxis).normalize();
      basisMat.makeBasis(xAxis, yAxis, zAxis);
      headMesh.quaternion.setFromRotationMatrix(basisMat);

      _ragOrientLimb(r.parts[2].mesh, lShoulder, lHand, upVec);
      _ragOrientLimb(r.parts[3].mesh, rShoulder, rHand, upVec);
      _ragOrientLimb(r.parts[4].mesh, lHip, lFoot, upVec);
      _ragOrientLimb(r.parts[5].mesh, rHip, rFoot, upVec);
    }
  }
}
