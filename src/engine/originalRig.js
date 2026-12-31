import * as THREE from "three";

let _assetsReady = false;
function _ensureAssets() {
  if (_assetsReady) return;
  initR6Assets();
  initSwordAsset();
  _assetsReady = true;
}

// Procedural R6 character rig, sculpted sword, hats/back accessories, facial expressions & animations
    // ---------------- Shared Procedural R6 Geometry ----------------
    let sharedR6Parts = null;
    let sharedFaceGeo = null;

    const FACE_EXPRESSIONS = [
      { id: 'smile',     label: 'Smile' },
      { id: 'grin',      label: 'Grin' },
      { id: 'cool',      label: 'Cool' },
      { id: 'wink',      label: 'Wink' },
      { id: 'smug',      label: 'Smug' },
      { id: 'angry',     label: 'Angry' },
      { id: 'surprised', label: 'Whoa' },
      { id: 'happy',     label: 'Happy' },
      { id: 'sleepy',    label: 'Sleepy' },
      { id: 'hurt',      label: 'Oof' }
    ];
    const VALID_FACES = new Set(FACE_EXPRESSIONS.map(f => f.id).concat(['blink', 'ko', 'frozen']));
    const _faceTexCache = new Map();

    const HAT_ACCESSORIES = [
      { id: 'none',     label: 'None' },
      { id: 'dominus',  label: 'Dominus' },
      { id: 'crown',    label: 'Crown' },
      { id: 'valkyrie', label: 'Valkyrie' },
      { id: 'tophat',   label: 'Top Hat' },
      { id: 'cap',      label: 'Cap' },
      { id: 'wizard',   label: 'Wizard' },
      { id: 'halo',     label: 'Halo' },
      { id: 'bandana',  label: 'Bandana' },
      { id: 'horns',    label: 'Horns' }
    ];
    const BACK_ACCESSORIES = [
      { id: 'none',      label: 'None' },
      { id: 'cape',      label: 'Cape' },
      { id: 'wings',     label: 'Wings' },
      { id: 'darkwings', label: 'Dark Wing' },
      { id: 'katana',    label: 'Katanas' },
      { id: 'shield',    label: 'Shield' },
      { id: 'jetpack',   label: 'Jetpack' }
    ];
    const VALID_HATS = new Set(HAT_ACCESSORIES.map(a => a.id));
    const WEAPON_SKINS = [
      { id: 'classic',  label: 'Classic',  blade: 0xffffff, emissive: 0x000000, emissiveIntensity: 0,    guard: 0x64748b, trim: 0xd9a441, grip: 0xffffff, roughness: 0.22, metalness: 0.88, clearcoat: 0.55, trailCore: 0xfff8dc, trailGlow: 0xf5cd30, alpha: 1 },
      { id: 'crimson',  label: 'Crimson',  blade: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.85, guard: 0x1f2937, trim: 0xf87171, grip: 0x450a0a, roughness: 0.20, metalness: 0.72, clearcoat: 0.78, trailCore: 0xfee2e2, trailGlow: 0xef4444, alpha: 1 },
      { id: 'sunblade', label: 'Sunblade', blade: 0xfde047, emissive: 0xd97706, emissiveIntensity: 1.05, guard: 0x78350f, trim: 0xfef08a, grip: 0x451a03, roughness: 0.16, metalness: 0.92, clearcoat: 0.85, trailCore: 0xffffff, trailGlow: 0xfbbf24, alpha: 1 },
      { id: 'void',     label: 'Obsidian', blade: 0x1e1b4b, emissive: 0x6d28d9, emissiveIntensity: 0.95, guard: 0x0f172a, trim: 0xa78bfa, grip: 0x09090b, roughness: 0.18, metalness: 0.82, clearcoat: 0.88, trailCore: 0xe9d5ff, trailGlow: 0x8b5cf6, alpha: 1 },
      { id: 'frost',    label: 'Frost',    blade: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.82, guard: 0x334155, trim: 0x7dd3fc, grip: 0x0c4a6e, roughness: 0.12, metalness: 0.35, clearcoat: 0.95, trailCore: 0xf0f9ff, trailGlow: 0x38bdf8, alpha: 0.86 },
      { id: 'emerald',  label: 'Venom',    blade: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85, guard: 0x064e3b, trim: 0x6ee7b7, grip: 0x052e16, roughness: 0.20, metalness: 0.68, clearcoat: 0.78, trailCore: 0xd1fae5, trailGlow: 0x10b981, alpha: 1 }
    ];
    const VALID_BACKS = new Set(BACK_ACCESSORIES.map(a => a.id));
    const VALID_WEAPONS = new Set(WEAPON_SKINS.map(w => w.id));
    const _weaponMatCache = new Map();
    function applyWeaponSkinsConfig(list) {
      if (!Array.isArray(list) || !list.length) return;
      const parseHex = (v) => typeof v === 'string' ? parseInt(v, 16) : v;
      WEAPON_SKINS.length = 0;
      VALID_WEAPONS.clear();
      _weaponMatCache.clear();
      list.forEach(item => {
        const entry = {
          ...item,
          blade: parseHex(item.blade),
          emissive: parseHex(item.emissive),
          guard: parseHex(item.guard),
          trim: parseHex(item.trim),
          grip: parseHex(item.grip),
          trailCore: parseHex(item.trailCore),
          trailGlow: parseHex(item.trailGlow)
        };
        WEAPON_SKINS.push(entry);
        VALID_WEAPONS.add(entry.id);
      });
    }
    function getWeaponSkin(id) {
      return WEAPON_SKINS.find(w => w.id === id) || WEAPON_SKINS[0];
    }
    function _getWeaponMats(id) {
      const skin = getWeaponSkin(id);
      if (_weaponMatCache.has(skin.id)) return _weaponMatCache.get(skin.id);
      const bladeBase = sharedSwordParts[0].mat;
      const gripBase = sharedSwordParts[3].mat;
      const pack = {
        blade: new THREE.MeshPhysicalMaterial({
          map: bladeBase.map, color: skin.blade,
          emissive: skin.emissive, emissiveIntensity: skin.emissiveIntensity,
          roughness: skin.roughness, metalness: skin.metalness,
          clearcoat: skin.clearcoat, clearcoatRoughness: 0.12,
          transparent: skin.alpha < 0.99, opacity: skin.alpha,
          side: THREE.DoubleSide, toneMapped: skin.emissiveIntensity < 0.7
        }),
        guard: new THREE.MeshStandardMaterial({ color: skin.guard, roughness: 0.26, metalness: 0.82 }),
        trim: new THREE.MeshStandardMaterial({ color: skin.trim, roughness: 0.22, metalness: 0.86 }),
        grip: new THREE.MeshStandardMaterial({ map: gripBase.map, color: skin.grip, roughness: 0.72, metalness: 0.14 })
      };
      _weaponMatCache.set(skin.id, pack);
      return pack;
    }

    function clearAccessoryGroup(group) {
      const geos = new Set();
      const mats = new Set();
      while (group.children.length > 0) {
        const ch = group.children.pop();
        ch.traverse(obj => {
          if (obj.geometry) geos.add(obj.geometry);
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach(m => mats.add(m));
            else mats.add(obj.material);
          }
        });
      }
      geos.forEach(g => g.dispose());
      mats.forEach(m => m.dispose());
    }

    function _accMesh(geo, color, opts = {}) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness !== undefined ? opts.roughness : 0.42,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.12,
        emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
        emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
        side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide
      });
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = !opts.noShadow;
      m.receiveShadow = false;
      return m;
    }

    function _makeLathe(pts, segs = 48, phiStart = 0, phiLen = Math.PI * 2) {
      const v2 = pts.map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(v2, segs, phiStart, phiLen);
      g.computeVertexNormals();
      return g;
    }

    function _makeBevelExtrude(shape, depth, bevel = 0.025, curveSegs = 28) {
      const g = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel * 0.85,
        bevelSegments: 4,
        curveSegments: curveSegs
      });
      g.computeVertexNormals();
      return g;
    }

    function _makeTaperedTubeGeo(curve, segs, radialSegs, radiusFn, capEnds = true) {
      const frames = curve.computeFrenetFrames(segs, false);
      const pos = [], idx = [];
      const pt = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        curve.getPointAt(u, pt);
        const rad = Math.max(0.002, radiusFn(u));
        const N = frames.normals[i];
        const B = frames.binormals[i];
        for (let j = 0; j <= radialSegs; j++) {
          const ang = (j / radialSegs) * Math.PI * 2;
          const sinA = Math.sin(ang), cosA = Math.cos(ang);
          v.set(
            pt.x + rad * (cosA * N.x + sinA * B.x),
            pt.y + rad * (cosA * N.y + sinA * B.y),
            pt.z + rad * (cosA * N.z + sinA * B.z)
          );
          pos.push(v.x, v.y, v.z);
        }
      }
      const stride = radialSegs + 1;
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = b + 1;
          const d = a + 1;
          idx.push(a, d, b, b, d, c);
        }
      }
      if (capEnds) {
        const startC = pos.length / 3;
        curve.getPointAt(0, pt);
        pos.push(pt.x, pt.y, pt.z);
        for (let j = 0; j < radialSegs; j++) idx.push(startC, j + 1, j);
        const endC = pos.length / 3;
        curve.getPointAt(1, pt);
        pos.push(pt.x, pt.y, pt.z);
        const lastRow = segs * stride;
        for (let j = 0; j < radialSegs; j++) idx.push(endC, lastRow + j, lastRow + j + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    function _bendGeoZ(geo, radius, zDir = 1) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const ang = x / radius;
        const r = radius + z * zDir;
        p.setXYZ(i, Math.sin(ang) * r, y, (Math.cos(ang) - 1) * r * zDir + z);
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    }

    function _makeDrapedClothGeo(wTop, wBot, h, segX, segY, folds, foldAmp, curveBack = 0.22) {
      const pos = [], idx = [];
      for (let r = 0; r <= segY; r++) {
        const v = r / segY; // 0 = top, 1 = bottom
        const y = -v * h;
        const w = wTop + (wBot - wTop) * Math.pow(v, 0.85);
        const arch = -Math.sin(v * Math.PI * 0.65) * curveBack;
        for (let c = 0; c <= segX; c++) {
          const u = c / segX - 0.5;
          const x = u * w;
          const fold = Math.sin(u * Math.PI * 2 * folds) * foldAmp * (0.18 + v * 0.82);
          const edgeCurl = -Math.abs(u) * 0.14 * (0.4 + v * 0.6);
          pos.push(x, y, arch + fold + edgeCurl);
        }
      }
      const stride = segX + 1;
      for (let r = 0; r < segY; r++) {
        for (let c = 0; c < segX; c++) {
          const a = r * stride + c;
          const b = (r + 1) * stride + c;
          const cc = b + 1;
          const d = a + 1;
          idx.push(a, d, b, b, d, cc);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    function _makeFeatherGeo(len, width, thickness = 0.045, curveUp = 0.18) {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.bezierCurveTo(len * 0.28, width * 0.65, len * 0.72, width * 0.58 + curveUp, len, curveUp * 0.45);
      s.bezierCurveTo(len * 0.78, -width * 0.22 + curveUp * 0.35, len * 0.32, -width * 0.48, 0, -width * 0.12);
      s.closePath();
      const g = _makeBevelExtrude(s, thickness, thickness * 0.48, 20);
      g.translate(0, 0, -thickness * 0.5);
      return g;
    }

    function _makeFiveStarGeo(outerR, innerR, depth = 0.03) {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        if (i === 0) s.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else s.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      s.closePath();
      return _makeBevelExtrude(s, depth, depth * 0.45, 8);
    }

    function buildHatAccessory(id) {
      if (!id || id === 'none' || !VALID_HATS.has(id)) return null;
      const group = new THREE.Group();
      const refs = {};
      let animType = null;

      switch (id) {
        case 'dominus': {
          // Sculpted high-poly Cleave cathedral cowl framing +Z cleanly with beveled gold filigree & curved side wings
          const hoodCol = 0x1b212d;
          const trimCol = 0xf5cd30;

          // Smooth arched cowl wrapping sides & back of head (open front framing face)
          const cowlPts = [
            [0.72, 0.02], [0.76, 0.30], [0.75, 0.62], [0.71, 0.90],
            [0.62, 1.12], [0.44, 1.25], [0.20, 1.32], [0.00, 1.34]
          ];
          const cowl = _accMesh(_makeLathe(cowlPts, 48, Math.PI * 0.28, Math.PI * 1.44), hoodCol, {
            roughness: 0.46, metalness: 0.26, doubleSided: true
          });
          cowl.position.set(0, 0.0, -0.05);
          cowl.scale.set(1.04, 1.0, 1.12);
          group.add(cowl);

          // Sculpted arched front hood visor peak
          const archCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.68, 0.14, 0.38),
            new THREE.Vector3(-0.74, 0.60, 0.44),
            new THREE.Vector3(-0.56, 1.00, 0.56),
            new THREE.Vector3(0,     1.18, 0.72),
            new THREE.Vector3(0.56,  1.00, 0.56),
            new THREE.Vector3(0.74,  0.60, 0.44),
            new THREE.Vector3(0.68,  0.14, 0.38)
          ]);
          const trimGeo = _makeTaperedTubeGeo(archCurve, 44, 16, u => 0.058 + Math.sin(u * Math.PI) * 0.024);
          group.add(_accMesh(trimGeo, trimCol, { roughness: 0.24, metalness: 0.85 }));

          // Inner recessed dark shadow rim behind trim
          const rimGeo = _makeTaperedTubeGeo(archCurve, 36, 14, () => 0.088);
          const rim = _accMesh(rimGeo, hoodCol, { roughness: 0.5, metalness: 0.22 });
          rim.position.set(0, 0.02, -0.07);
          group.add(rim);

          // Swept cathedral cowl crest ridge along top center
          const crestCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 1.18, 0.70),
            new THREE.Vector3(0, 1.38, 0.26),
            new THREE.Vector3(0, 1.36, -0.24),
            new THREE.Vector3(0, 1.06, -0.76)
          ]);
          group.add(_accMesh(_makeTaperedTubeGeo(crestCurve, 28, 14, u => 0.052 * (1 - u * 0.35)), trimCol, { roughness: 0.24, metalness: 0.85 }));

          // Multi-feathered curved side wing crests
          [-1, 1].forEach(side => {
            const wg = new THREE.Group();
            wg.position.set(side * 0.68, 0.66, -0.10);
            for (let f = 0; f < 3; f++) {
              const fg = _makeFeatherGeo(0.72 - f * 0.12, 0.22 - f * 0.02, 0.048, 0.16);
              const fm = _accMesh(fg, f === 1 ? trimCol : hoodCol, {
                roughness: f === 1 ? 0.24 : 0.42,
                metalness: f === 1 ? 0.85 : 0.32
              });
              fm.rotation.set(0.18 + f * 0.12, -side * (Math.PI * 0.52 + 0.18), side * (0.68 - f * 0.36));
              fm.position.set(side * 0.04, 0.16 - f * 0.12, -f * 0.04);
              wg.add(fm);
            }
            group.add(wg);
          });

          // Sculpted faceted forehead ruby gem in beveled gold bezel
          const bezel = _accMesh(_makeLathe([[0,0],[0.15,0],[0.17,0.06],[0.12,0.09],[0,0.09]], 32), trimCol, { roughness: 0.22, metalness: 0.88 });
          bezel.rotation.x = Math.PI / 2;
          bezel.position.set(0, 1.18, 0.68);
          const gem = _accMesh(new THREE.OctahedronGeometry(0.125, 1), 0xef4444, {
            roughness: 0.12, metalness: 0.35, emissive: 0x991b1b, emissiveIntensity: 0.62
          });
          gem.scale.set(0.88, 1.22, 0.68);
          gem.position.set(0, 1.18, 0.77);
          group.add(bezel, gem);
          break;
        }
        case 'crown': {
          // Sculpted royal gold crown with curved flared lathe band, gothic arch tines, orbs & bezel-set gems
          const gold = 0xf5cd30;
          const bandPts = [
            [0.54, 0.87], [0.58, 0.89], [0.59, 0.94], [0.57, 1.00],
            [0.60, 1.06], [0.64, 1.12], [0.61, 1.15], [0.56, 1.14],
            [0.54, 1.04], [0.52, 0.90], [0.54, 0.87]
          ];
          group.add(_accMesh(_makeLathe(bandPts, 64), gold, { roughness: 0.22, metalness: 0.88 }));
          // Royal velvet inner cap
          const velvet = _accMesh(_makeLathe([[0,1.02],[0.38,1.22],[0.53,1.10],[0.51,0.94],[0,0.94]], 40), 0x991b1b, { roughness: 0.82, metalness: 0.04 });
          group.add(velvet);

          const tineShape = new THREE.Shape();
          tineShape.moveTo(-0.19, 0);
          tineShape.bezierCurveTo(-0.16, 0.18, -0.06, 0.34, 0, 0.44);
          tineShape.bezierCurveTo(0.06, 0.34, 0.16, 0.18, 0.19, 0);
          tineShape.closePath();
          const tineGeo = _makeBevelExtrude(tineShape, 0.065, 0.022, 24);
          tineGeo.translate(0, 0, -0.0325);

          const gemColors = [0xef4444, 0x2563eb, 0x10b981, 0xef4444, 0x2563eb, 0x10b981];
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const holder = new THREE.Group();
            holder.rotation.y = a;
            const tine = _accMesh(tineGeo, gold, { roughness: 0.22, metalness: 0.88 });
            tine.position.set(0, 1.11, 0.61);
            tine.rotation.x = 0.14;
            const orb = _accMesh(new THREE.SphereGeometry(0.072, 20, 16), gold, { roughness: 0.18, metalness: 0.9 });
            orb.position.set(0, 1.56, 0.67);
            const bezel = _accMesh(_makeLathe([[0,0],[0.095,0],[0.105,0.035],[0.075,0.055],[0,0.055]], 24), gold, { roughness: 0.2, metalness: 0.9 });
            bezel.rotation.x = Math.PI / 2;
            bezel.position.set(0, 1.00, 0.56);
            const gem = _accMesh(new THREE.OctahedronGeometry(0.072, 1), gemColors[i], {
              roughness: 0.1, metalness: 0.3, emissive: gemColors[i], emissiveIntensity: 0.38
            });
            gem.position.set(0, 1.00, 0.61);
            holder.add(tine, orb, bezel, gem);
            group.add(holder);
          }
          break;
        }
        case 'valkyrie': {
          const silver = 0xe2e8f0;
          const gold = 0xf5cd30;
          // Sculpted curved Nordic circlet helm
          const bandPts = [
            [0.61, 0.82], [0.64, 0.85], [0.64, 0.96], [0.65, 1.04],
            [0.61, 1.08], [0.58, 1.04], [0.58, 0.84], [0.61, 0.82]
          ];
          group.add(_accMesh(_makeLathe(bandPts, 56), silver, { roughness: 0.22, metalness: 0.84 }));
          const trimRing = _accMesh(new THREE.TorusGeometry(0.64, 0.03, 16, 56), gold, { roughness: 0.22, metalness: 0.88 });
          trimRing.rotation.x = Math.PI / 2;
          trimRing.position.set(0, 0.94, 0);
          group.add(trimRing);

          // Sculpted crown dome inside helm
          const dome = _accMesh(new THREE.SphereGeometry(0.61, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), silver, { roughness: 0.26, metalness: 0.78 });
          dome.position.set(0, 0.78, 0);
          group.add(dome);

          // Beveled Nordic V-brow emblem
          const crestShape = new THREE.Shape();
          crestShape.moveTo(0, -0.14);
          crestShape.lineTo(0.22, 0.14);
          crestShape.lineTo(0.08, 0.24);
          crestShape.lineTo(0, 0.08);
          crestShape.lineTo(-0.08, 0.24);
          crestShape.lineTo(-0.22, 0.14);
          crestShape.closePath();
          const crestGeo = _makeBevelExtrude(crestShape, 0.06, 0.02, 16);
          const crest = _accMesh(crestGeo, gold, { roughness: 0.2, metalness: 0.9 });
          crest.position.set(0, 0.96, 0.60);
          group.add(crest);

          // Multi-layered individually curved Valkyrie wings (6 sculpted feathers per side)
          [-1, 1].forEach(side => {
            const wg = new THREE.Group();
            wg.position.set(side * 0.62, 0.94, -0.02);
            const scroll = _accMesh(_makeLathe([[0,0],[0.13,0],[0.16,0.06],[0.10,0.12],[0,0.12]], 24), gold, { roughness: 0.22, metalness: 0.88 });
            scroll.rotation.z = -side * Math.PI / 2;
            wg.add(scroll);
            for (let i = 0; i < 6; i++) {
              const t = i / 5;
              const fLen = 0.86 - t * 0.34;
              const fg = _makeFeatherGeo(fLen, 0.18 - t * 0.03, 0.038, 0.14);
              const fm = _accMesh(fg, i % 2 === 0 ? silver : 0xf8fafc, { roughness: 0.26, metalness: i % 2 === 0 ? 0.65 : 0.25 });
              fm.position.set(side * 0.05, 0.04 - t * 0.08, -0.02 - t * 0.06);
              fm.rotation.set(0.22 + t * 0.12, -side * (Math.PI * 0.48 + 0.16 + t * 0.08), side * (0.76 - t * 0.92));
              wg.add(fm);
            }
            group.add(wg);
          });
          break;
        }
        case 'tophat': {
          // Smooth bell-curved lathe top hat with rolled brim, pleated silk band & rounded beveled gold buckle
          const blk = 0x16181f;
          const brimPts = [
            [0.50, 0.90], [0.66, 0.90], [0.80, 0.93], [0.88, 0.99],
            [0.86, 1.03], [0.79, 0.99], [0.66, 0.95], [0.51, 0.95]
          ];
          const crownPts = [
            [0.50, 0.94], [0.51, 1.08], [0.50, 1.24], [0.53, 1.46],
            [0.58, 1.66], [0.59, 1.76], [0.54, 1.80], [0.32, 1.81], [0.00, 1.81]
          ];
          const ribbonPts = [
            [0.515, 0.96], [0.525, 1.01], [0.52, 1.08], [0.53, 1.13], [0.515, 1.15]
          ];
          group.add(
            _accMesh(_makeLathe(brimPts, 64), blk, { roughness: 0.46, metalness: 0.16, doubleSided: true }),
            _accMesh(_makeLathe(crownPts, 64), blk, { roughness: 0.44, metalness: 0.16 }),
            _accMesh(_makeLathe(ribbonPts, 64), 0xb91c1c, { roughness: 0.35, metalness: 0.22 })
          );
          const bShape = new THREE.Shape();
          bShape.moveTo(-0.12, -0.09); bShape.lineTo(0.12, -0.09); bShape.lineTo(0.12, 0.09); bShape.lineTo(-0.12, 0.09); bShape.closePath();
          const hole = new THREE.Path();
          hole.moveTo(-0.07, -0.05); hole.lineTo(0.07, -0.05); hole.lineTo(0.07, 0.05); hole.lineTo(-0.07, 0.05); hole.closePath();
          bShape.holes.push(hole);
          const buckle = _accMesh(_makeBevelExtrude(bShape, 0.036, 0.015, 16), 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
          buckle.position.set(0, 1.06, 0.52);
          group.add(buckle);
          break;
        }
        case 'cap': {
          // High-poly stitched 6-panel baseball cap with contoured curved visor & embroidered patch
          const red = 0xdc2626;
          const darkRed = 0xb91c1c;
          const wht = 0xf8fafc;
          const dome = _accMesh(new THREE.SphereGeometry(0.64, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.54), red, {
            roughness: 0.62, metalness: 0.05, doubleSided: true
          });
          dome.position.set(0, 0.82, 0);
          dome.scale.set(1.0, 0.96, 1.04);
          group.add(dome);
          // Smooth curved stitched visor extruded and arched downward across the brow
          const vShape = new THREE.Shape();
          vShape.moveTo(-0.56, 0);
          vShape.bezierCurveTo(-0.48, 0.62, -0.22, 0.82, 0, 0.84);
          vShape.bezierCurveTo(0.22, 0.82, 0.48, 0.62, 0.56, 0);
          vShape.bezierCurveTo(0.32, 0.14, -0.32, 0.14, -0.56, 0);
          const visorGeo = _makeBevelExtrude(vShape, 0.05, 0.022, 28);
          visorGeo.rotateX(Math.PI / 2);
          // Curve visor gently down on the sides
          const vp = visorGeo.attributes.position;
          for (let i = 0; i < vp.count; i++) {
            const x = vp.getX(i), y = vp.getY(i), z = vp.getZ(i);
            vp.setY(i, y - x * x * 0.36 - z * 0.08);
          }
          vp.needsUpdate = true;
          visorGeo.computeVertexNormals();
          const visor = _accMesh(visorGeo, darkRed, { roughness: 0.6, metalness: 0.06 });
          visor.position.set(0, 0.86, 0.30);
          group.add(visor);
          // Crown button & front sculpted emblem patch
          const button = _accMesh(new THREE.SphereGeometry(0.085, 24, 16), wht, { roughness: 0.45 });
          button.scale.set(1, 0.72, 1);
          button.position.set(0, 1.44, 0);
          const pShape = new THREE.Shape();
          pShape.absellipse(0, 0, 0.18, 0.12, 0, Math.PI * 2, false, 0);
          const patch = _accMesh(_makeBevelExtrude(pShape, 0.032, 0.012, 24), wht, { roughness: 0.68 });
          patch.position.set(0, 1.06, 0.59);
          patch.rotation.x = -0.38;
          group.add(button, patch);
          break;
        }
        case 'wizard': {
          // Wide wavy lathe brim + organic S-curved tapered spire + braided gold band + beveled 5-point stars
          const indigo = 0x312e81;
          const gold = 0xf5cd30;
          const brimGeo = _makeLathe([
            [0.48, 0.90], [0.70, 0.90], [0.92, 0.94], [1.06, 0.99],
            [1.08, 1.02], [0.96, 0.98], [0.72, 0.94], [0.50, 0.95]
          ], 64);
          // Subtle organic brim ripple
          const bp = brimGeo.attributes.position;
          for (let i = 0; i < bp.count; i++) {
            const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
            const r = Math.hypot(x, z);
            if (r > 0.62) {
              const ang = Math.atan2(z, x);
              bp.setY(i, y + Math.sin(ang * 3 + 0.5) * 0.055 * (r - 0.62));
            }
          }
          bp.needsUpdate = true;
          brimGeo.computeVertexNormals();
          group.add(_accMesh(brimGeo, indigo, { roughness: 0.66, metalness: 0.08, doubleSided: true }));

          // Organic S-bent tapering wizard spire
          const spireCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0.92, 0),
            new THREE.Vector3(0.02, 1.28, -0.06),
            new THREE.Vector3(0.08, 1.62, -0.22),
            new THREE.Vector3(0.14, 1.88, -0.44),
            new THREE.Vector3(0.18, 2.02, -0.68)
          ]);
          const spireGeo = _makeTaperedTubeGeo(spireCurve, 40, 32, u => 0.57 * Math.pow(1 - u, 1.05));
          group.add(_accMesh(spireGeo, indigo, { roughness: 0.66, metalness: 0.08 }));

          // Braided golden rope band
          const band = _accMesh(new THREE.TorusGeometry(0.56, 0.058, 20, 56), gold, { roughness: 0.28, metalness: 0.82 });
          band.rotation.x = Math.PI / 2;
          band.position.set(0, 1.02, -0.01);
          group.add(band);

          // Sculpted 5-point gold stars orbiting spire
          const starGeo = _makeFiveStarGeo(0.105, 0.044, 0.026);
          [
            [0.03, 1.32, 0.27, -0.18, 0],
            [0.26, 1.48, 0.08, -0.2, 0.85],
            [-0.14, 1.62, -0.09, -0.25, -0.75]
          ].forEach(([x, y, z, rx, ry]) => {
            const st = _accMesh(starGeo, gold, { roughness: 0.2, metalness: 0.72, emissive: 0xd97706, emissiveIntensity: 0.45 });
            st.position.set(x, y, z);
            st.rotation.set(rx, ry, 0.2);
            group.add(st);
          });
          break;
        }
        case 'halo': {
          // Ultra-smooth sculpted double-bezel halo torus + floating star motes
          const ring = new THREE.Group();
          ring.position.set(0, 1.44, 0);
          const outer = _accMesh(new THREE.TorusGeometry(0.52, 0.068, 28, 72), 0xfde047, {
            roughness: 0.16, metalness: 0.82, emissive: 0xf59e0b, emissiveIntensity: 0.9, noShadow: true
          });
          outer.rotation.x = Math.PI / 2;
          const inner = _accMesh(new THREE.TorusGeometry(0.42, 0.022, 16, 64), 0xfef9c3, {
            roughness: 0.12, metalness: 0.65, emissive: 0xfde047, emissiveIntensity: 1.15, noShadow: true
          });
          inner.rotation.x = Math.PI / 2;
          ring.add(outer, inner);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            const mote = _accMesh(new THREE.OctahedronGeometry(0.052, 1), 0xfef08a, {
              roughness: 0.1, metalness: 0.4, emissive: 0xfacc15, emissiveIntensity: 1.1, noShadow: true
            });
            mote.position.set(Math.sin(a) * 0.66, 0, Math.cos(a) * 0.66);
            ring.add(mote);
          }
          group.add(ring);
          refs.ring = ring;
          animType = 'halo';
          break;
        }
        case 'bandana': {
          // Contoured ribbed cloth headband + rounded double knot + softly rippling high-poly cloth tails
          const red = 0xdc2626;
          const darkRed = 0xb91c1c;
          const bandPts = [
            [0.612, 0.77], [0.630, 0.80], [0.625, 0.84], [0.636, 0.89],
            [0.624, 0.93], [0.632, 0.96], [0.608, 0.98]
          ];
          group.add(_accMesh(_makeLathe(bandPts, 64), red, { roughness: 0.72, metalness: 0.04, doubleSided: true }));
          const knot = _accMesh(new THREE.SphereGeometry(0.145, 24, 18), darkRed, { roughness: 0.72, metalness: 0.04 });
          knot.scale.set(1.18, 0.92, 0.95);
          knot.position.set(0, 0.88, -0.64);
          group.add(knot);
          const tails = new THREE.Group();
          tails.position.set(0, 0.86, -0.68);
          const t1 = _accMesh(_makeDrapedClothGeo(0.15, 0.22, 0.82, 8, 16, 1.5, 0.025, 0.14), red, { roughness: 0.72, doubleSided: true });
          t1.position.set(-0.10, -0.02, -0.04);
          t1.rotation.set(0.28, -0.14, -0.22);
          const t2 = _accMesh(_makeDrapedClothGeo(0.14, 0.20, 0.68, 8, 14, 1.5, 0.022, 0.12), darkRed, { roughness: 0.72, doubleSided: true });
          t2.position.set(0.10, -0.02, -0.04);
          t2.rotation.set(0.22, 0.14, 0.26);
          tails.add(t1, t2);
          group.add(tails);
          refs.tails = tails;
          animType = 'bandana';
          break;
        }
        case 'horns': {
          // Smoothly twisting organic ridged demon horns tapering from wide obsidian root to sharp crimson tip
          [-1, 1].forEach(side => {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(side * 0.36, 0.94, 0.04),
              new THREE.Vector3(side * 0.54, 1.12, 0.12),
              new THREE.Vector3(side * 0.72, 1.32, 0.14),
              new THREE.Vector3(side * 0.76, 1.56, 0.04),
              new THREE.Vector3(side * 0.66, 1.76, 0.18)
            ]);
            const hornGeo = _makeTaperedTubeGeo(curve, 36, 24, u => {
              const base = 0.165 * Math.pow(1 - u, 0.92);
              const ridge = 1 + Math.sin(u * Math.PI * 16) * 0.07 * (1 - u);
              return base * ridge;
            });
            // Smooth vertex color blend obsidian root -> crimson tip
            const mat = new THREE.MeshStandardMaterial({
              color: 0x2a141c,
              roughness: 0.30,
              metalness: 0.38,
              emissive: 0x7f1d1d,
              emissiveIntensity: 0.35
            });
            const hornMesh = new THREE.Mesh(hornGeo, mat);
            hornMesh.castShadow = true;
            hornMesh.receiveShadow = false;
            // Sculpted gold root collar ring
            const collar = _accMesh(new THREE.TorusGeometry(0.16, 0.032, 16, 32), 0xf5cd30, { roughness: 0.24, metalness: 0.85 });
            collar.position.set(side * 0.38, 0.96, 0.05);
            collar.rotation.set(Math.PI / 2 - 0.32, 0, -side * 0.68);
            group.add(hornMesh, collar);
          });
          break;
        }
      }
      return { group, animType, refs };
    }

    function buildBackAccessory(id) {
      if (!id || id === 'none' || !VALID_BACKS.has(id)) return null;
      const group = new THREE.Group();
      const refs = {};
      let animType = null;

      switch (id) {
        case 'cape': {
          // High-resolution draped royal velvet cape with natural vertical folds, gold trim & shoulder chain
          const pivot = new THREE.Group();
          pivot.position.set(0, 0.96, -0.52);
          const clothGeo = _makeDrapedClothGeo(1.72, 2.38, 2.34, 28, 24, 3.0, 0.075, 0.24);
          const cloth = _accMesh(clothGeo, 0xb91c1c, { roughness: 0.78, metalness: 0.05, doubleSided: true });
          group.add(pivot);
          pivot.add(cloth);
          // Gold embroidered hem border matching the bottom fold curve
          const hemCurvePts = [];
          for (let i = 0; i <= 20; i++) {
            const u = i / 20 - 0.5;
            const fold = Math.sin(u * Math.PI * 2 * 3.0) * 0.075;
            const edgeCurl = -Math.abs(u) * 0.14;
            hemCurvePts.push(new THREE.Vector3(u * 2.38, -2.32, -Math.sin(Math.PI * 0.65) * 0.24 + fold + edgeCurl));
          }
          const hemCurve = new THREE.CatmullRomCurve3(hemCurvePts);
          pivot.add(_accMesh(_makeTaperedTubeGeo(hemCurve, 36, 12, () => 0.055), 0xf5cd30, { roughness: 0.26, metalness: 0.84 }));
          // Sculpted round shoulder medallions
          [-0.80, 0.80].forEach(cx => {
            const med = _accMesh(_makeLathe([[0,0],[0.16,0],[0.18,0.05],[0.11,0.10],[0,0.11]], 28), 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
            med.rotation.x = Math.PI / 2;
            med.position.set(cx, 0.02, -0.02);
            pivot.add(med);
          });
          // Draped gold collar chain connecting medallions across shoulders
          const chainCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.78, 0.02, 0.02),
            new THREE.Vector3(-0.38, -0.14, 0.08),
            new THREE.Vector3(0, -0.20, 0.09),
            new THREE.Vector3(0.38, -0.14, 0.08),
            new THREE.Vector3(0.78, 0.02, 0.02)
          ]);
          pivot.add(_accMesh(_makeTaperedTubeGeo(chainCurve, 28, 12, () => 0.032), 0xf5cd30, { roughness: 0.24, metalness: 0.86 }));
          refs.pivot = pivot;
          animType = 'cape';
          break;
        }
        case 'wings': {
          // Sculpted feathered angel wings: curved golden wing-bone + 10 beveled curved feathers per wing
          const makeWing = (side) => {
            const wg = new THREE.Group();
            wg.position.set(side * 0.24, 0.44, -0.56);
            const armCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(side * 0.48, 0.62, -0.12),
              new THREE.Vector3(side * 1.18, 1.02, -0.22),
              new THREE.Vector3(side * 1.76, 0.78, -0.32)
            ]);
            wg.add(_accMesh(_makeTaperedTubeGeo(armCurve, 32, 16, u => 0.11 * (1 - u * 0.55)), 0xf5cd30, { roughness: 0.24, metalness: 0.84 }));
            // Upper primary flight feathers (7 long sculpted curved blades)
            for (let i = 0; i < 7; i++) {
              const t = i / 6;
              const fLen = 1.62 - t * 0.52;
              const fg = _makeFeatherGeo(fLen, 0.30 - t * 0.04, 0.042, 0.22);
              const fm = _accMesh(fg, i % 2 === 0 ? 0xf8fafc : 0xe2e8f0, { roughness: 0.56, metalness: 0.08 });
              const origin = new THREE.Vector3();
              armCurve.getPointAt(0.22 + t * 0.72, origin);
              fm.position.copy(origin);
              if (side < 0) fm.scale.x = -1;
              fm.rotation.set(0.08, side * 0.08, side * (-0.32 - t * 0.78));
              wg.add(fm);
            }
            // Lower covert feather tier (4 lush layered feathers)
            for (let i = 0; i < 4; i++) {
              const t = i / 3;
              const fg = _makeFeatherGeo(0.95 - t * 0.2, 0.26, 0.045, 0.14);
              const fm = _accMesh(fg, 0xffffff, { roughness: 0.5, metalness: 0.06 });
              const origin = new THREE.Vector3();
              armCurve.getPointAt(0.18 + t * 0.52, origin);
              fm.position.set(origin.x, origin.y - 0.14, origin.z + 0.05);
              if (side < 0) fm.scale.x = -1;
              fm.rotation.set(0.12, side * 0.10, side * (-0.42 - t * 0.65));
              wg.add(fm);
            }
            return wg;
          };
          const lW = makeWing(1);
          const rW = makeWing(-1);
          group.add(lW, rW);
          refs.leftWing = lW;
          refs.rightWing = rW;
          animType = 'wings';
          break;
        }
        case 'darkwings': {
          // High-poly demon/dragon wings with articulated obsidian bones, claw & scalloped crimson membrane webs
          const boneCol = 0x161922;
          const webCol = 0x2b0b12;
          const accent = 0xdc2626;
          const makeDarkWing = (side) => {
            const wg = new THREE.Group();
            wg.position.set(side * 0.22, 0.42, -0.56);
            const armCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(side * 0.58, 0.66, -0.14),
              new THREE.Vector3(side * 1.38, 1.08, -0.26),
              new THREE.Vector3(side * 1.96, 0.72, -0.34)
            ]);
            wg.add(_accMesh(_makeTaperedTubeGeo(armCurve, 32, 16, u => 0.115 * (1 - u * 0.68)), boneCol, { roughness: 0.34, metalness: 0.42 }));
            // Thumb talon claw at wing apex
            const clawCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(side * 1.36, 1.06, -0.26),
              new THREE.Vector3(side * 1.44, 1.36, -0.12),
              new THREE.Vector3(side * 1.36, 1.54, 0.04)
            ]);
            wg.add(_accMesh(_makeTaperedTubeGeo(clawCurve, 16, 12, u => 0.075 * (1 - u * 0.92)), accent, { roughness: 0.25, metalness: 0.4, emissive: 0x7f1d1d, emissiveIntensity: 0.4 }));
            // 3 sweeping wing finger ribs
            const ribTips = [
              new THREE.Vector3(side * 1.88, -0.12, -0.30),
              new THREE.Vector3(side * 1.36, -0.54, -0.24),
              new THREE.Vector3(side * 0.76, -0.78, -0.18)
            ];
            ribTips.forEach((tip, ri) => {
              const mid = new THREE.Vector3(side * (1.28 - ri * 0.22), 0.34 - ri * 0.16, -0.22);
              const root = new THREE.Vector3(side * 1.28, 0.98, -0.24);
              const rCurve = new THREE.CatmullRomCurve3([root, mid, tip]);
              wg.add(_accMesh(_makeTaperedTubeGeo(rCurve, 22, 12, u => 0.055 * (1 - u * 0.65)), boneCol, { roughness: 0.34, metalness: 0.45 }));
            });
            // Smooth scalloped bat membrane shape
            const mShape = new THREE.Shape();
            mShape.moveTo(0, 0);
            mShape.bezierCurveTo(side * 0.56, 0.64, side * 1.22, 1.02, side * 1.94, 0.72);
            mShape.quadraticCurveTo(side * 1.72, 0.28, side * 1.88, -0.12);
            mShape.quadraticCurveTo(side * 1.54, -0.02, side * 1.36, -0.54);
            mShape.quadraticCurveTo(side * 1.04, -0.34, side * 0.76, -0.78);
            mShape.quadraticCurveTo(side * 0.42, -0.24, 0, -0.18);
            mShape.closePath();
            const memGeo = _makeBevelExtrude(mShape, 0.025, 0.008, 24);
            memGeo.translate(0, 0, -0.22);
            wg.add(_accMesh(memGeo, webCol, { roughness: 0.48, metalness: 0.18, emissive: 0x450a0a, emissiveIntensity: 0.45, doubleSided: true }));
            return wg;
          };
          const lW = makeDarkWing(1);
          const rW = makeDarkWing(-1);
          group.add(lW, rW);
          refs.leftWing = lW;
          refs.rightWing = rW;
          animType = 'wings';
          break;
        }
        case 'katana': {
          // Authentic curved sori twin katanas with spoked gold tsuba, braided tsuka hilt & brass kojiri cap
          [-1, 1].forEach(side => {
            const k = new THREE.Group();
            k.position.set(0, 0.08, -0.58 - (side === 1 ? 0.06 : 0));
            k.rotation.z = side * 0.70;
            const bladeCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(-0.08, -1.24, 0),
              new THREE.Vector3(0.01, -0.15, 0),
              new THREE.Vector3(0.02, 1.08, 0)
            ]);
            const sheath = _accMesh(_makeTaperedTubeGeo(bladeCurve, 32, 16, () => 0.085), 0x111827, { roughness: 0.24, metalness: 0.55 });
            sheath.scale.set(0.75, 1, 1.3);
            const kojiri = _accMesh(_makeLathe([[0,0],[0.09,0],[0.095,0.14],[0.06,0.18],[0,0.18]], 24), 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
            kojiri.position.set(-0.06, -1.32, 0);
            kojiri.scale.set(0.78, 1, 1.25);
            // Sculpted round tsuba guard with raised gold rim
            const tsuba = _accMesh(_makeLathe([[0,0],[0.24,0],[0.26,0.03],[0.24,0.06],[0,0.06]], 32), 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
            tsuba.position.set(0.02, 1.08, 0);
            // Diamond-wrapped ribbed hilt
            const hiltPts = [];
            for (let i = 0; i <= 14; i++) {
              const t = i / 14;
              hiltPts.push([0.068 + (i % 2 === 0 ? 0.010 : -0.004), 1.14 + t * 0.76]);
            }
            const hilt = _accMesh(_makeLathe(hiltPts, 24), side === 1 ? 0xdc2626 : 0x2563eb, { roughness: 0.62, metalness: 0.12 });
            hilt.position.set(0.02, 0, 0);
            hilt.scale.set(0.8, 1, 1.22);
            const pommel = _accMesh(_makeLathe([[0,0],[0.085,0],[0.09,0.09],[0.04,0.12],[0,0.12]], 24), 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
            pommel.position.set(0.02, 1.90, 0);
            pommel.scale.set(0.82, 1, 1.22);
            k.add(sheath, kojiri, tsuba, hilt, pommel);
            group.add(k);
          });
          break;
        }
        case 'shield': {
          // Sculpted curved convex gothic heater shield with raised beveled gold rim, flared cross, boss & rivets
          const mkHeater = (sc) => {
            const s = new THREE.Shape();
            s.moveTo(-0.70 * sc, 0.78 * sc);
            s.lineTo(0.70 * sc, 0.78 * sc);
            s.bezierCurveTo(0.76 * sc, 0.05 * sc, 0.56 * sc, -0.58 * sc, 0, -0.92 * sc);
            s.bezierCurveTo(-0.56 * sc, -0.58 * sc, -0.76 * sc, 0.05 * sc, -0.70 * sc, 0.78 * sc);
            s.closePath();
            return s;
          };
          const outerShape = mkHeater(1.0);
          const innerShape = mkHeater(0.84);
          outerShape.holes.push(innerShape);
          const frameGeo = _bendGeoZ(_makeBevelExtrude(outerShape, 0.11, 0.03, 32), 3.4, -1);
          const plateGeo = _bendGeoZ(_makeBevelExtrude(innerShape, 0.09, 0.015, 32), 3.4, -1);
          const plate = _accMesh(plateGeo, 0x475569, { roughness: 0.34, metalness: 0.72 });
          plate.position.set(0, 0.12, -0.71);
          const frame = _accMesh(frameGeo, 0xf5cd30, { roughness: 0.22, metalness: 0.88 });
          frame.position.set(0, 0.12, -0.72);
          // Sculpted flared heraldic cross
          const cShape = new THREE.Shape();
          cShape.moveTo(-0.10, 0.16); cShape.lineTo(-0.14, 0.62); cShape.lineTo(0.14, 0.62); cShape.lineTo(0.10, 0.16);
          cShape.lineTo(0.46, 0.20);  cShape.lineTo(0.46, -0.04); cShape.lineTo(0.10, 0.00);
          cShape.lineTo(0.14, -0.60); cShape.lineTo(-0.14, -0.60); cShape.lineTo(-0.10, 0.00);
          cShape.lineTo(-0.46, -0.04); cShape.lineTo(-0.46, 0.20); cShape.closePath();
          const crossGeo = _bendGeoZ(_makeBevelExtrude(cShape, 0.045, 0.016, 16), 3.4, -1);
          const cross = _accMesh(crossGeo, 0xdc2626, { roughness: 0.38, metalness: 0.18 });
          cross.position.set(0, 0.12, -0.75);
          // Central domed gold boss
          const boss = _accMesh(new THREE.SphereGeometry(0.15, 28, 20), 0xf5cd30, { roughness: 0.18, metalness: 0.9 });
          boss.scale.set(1, 1, 0.55);
          boss.position.set(0, 0.20, -0.77);
          group.add(plate, frame, cross, boss);
          break;
        }
        case 'jetpack': {
          // Sculpted retro twin-rocket jetpack with lathe tanks, thruster bells, manifold hoses & plasma cones
          const chassisShape = new THREE.Shape();
          chassisShape.moveTo(-0.56, 0.56); chassisShape.lineTo(0.56, 0.56);
          chassisShape.bezierCurveTo(0.68, 0.32, 0.64, -0.34, 0.48, -0.58);
          chassisShape.lineTo(-0.48, -0.58);
          chassisShape.bezierCurveTo(-0.64, -0.34, -0.68, 0.32, -0.56, 0.56);
          const chassisGeo = _makeBevelExtrude(chassisShape, 0.22, 0.04, 24);
          const chassis = _accMesh(chassisGeo, 0x334155, { roughness: 0.36, metalness: 0.64 });
          chassis.position.set(0, 0.12, -0.74);
          group.add(chassis);

          // Central power core ring
          const coreRing = _accMesh(new THREE.TorusGeometry(0.18, 0.042, 16, 36), 0x0ea5e9, {
            roughness: 0.14, metalness: 0.45, emissive: 0x0284c7, emissiveIntensity: 0.95
          });
          coreRing.position.set(0, 0.24, -0.78);
          group.add(coreRing);

          refs.flames = [];
          refs.bloomSprites = [];
          const tankPts = [
            [0.0, -0.56], [0.16, -0.54], [0.24, -0.44], [0.25, -0.10],
            [0.265, -0.06], [0.25, -0.02], [0.25, 0.36], [0.265, 0.40],
            [0.25, 0.44], [0.24, 0.66], [0.16, 0.80], [0.06, 0.88], [0.0, 0.90]
          ];
          const tankGeo = _makeLathe(tankPts, 44);
          const bellPts = [
            [0.14, 0.0], [0.12, -0.10], [0.18, -0.22], [0.27, -0.36], [0.23, -0.36], [0.15, -0.22], [0.09, -0.10]
          ];
          const bellGeo = _makeLathe(bellPts, 36);
          const flameGeo = _makeLathe([
            [0.0, -0.82], [0.10, -0.58], [0.17, -0.26], [0.14, -0.04], [0.0, 0.0]
          ], 28);
          const innerFlameGeo = _makeLathe([
            [0.0, -0.48], [0.06, -0.32], [0.095, -0.14], [0.075, -0.02], [0.0, 0.0]
          ], 20);
          // Shared additive radial bloom sprite texture for jetpack exhaust
          if (!window.__jetpackBloomTex) {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const ctx = c.getContext('2d');
            const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
            g.addColorStop(0.0, 'rgba(224, 247, 255, 1.0)');
            g.addColorStop(0.22, 'rgba(56, 189, 248, 0.85)');
            g.addColorStop(0.55, 'rgba(14, 165, 233, 0.28)');
            g.addColorStop(1.0, 'rgba(2, 132, 199, 0.0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 128, 128);
            window.__jetpackBloomTex = new THREE.CanvasTexture(c);
          }
          const outerFlameMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8, transparent: true, opacity: 0.9,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
          });
          const innerFlameMat = new THREE.MeshBasicMaterial({
            color: 0xf0f9ff, transparent: true, opacity: 0.96,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
          });
          const bloomSpriteMat = new THREE.SpriteMaterial({
            map: window.__jetpackBloomTex, color: 0x7dd3fc, transparent: true, opacity: 0.78,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
          });

          [-0.44, 0.44].forEach(tx => {
            const tank = _accMesh(tankGeo, 0xcbd5e1, { roughness: 0.24, metalness: 0.8 });
            tank.position.set(tx, 0.12, -0.84);
            const stripe = _accMesh(new THREE.TorusGeometry(0.258, 0.036, 16, 40), 0xdc2626, { roughness: 0.4, metalness: 0.2 });
            stripe.rotation.x = Math.PI / 2;
            stripe.position.set(tx, 0.32, -0.84);
            const bell = _accMesh(bellGeo, 0x1e293b, { roughness: 0.32, metalness: 0.78, doubleSided: true });
            bell.position.set(tx, -0.44, -0.84);
            const flame = new THREE.Mesh(flameGeo, outerFlameMat);
            flame.position.set(tx, -0.78, -0.84);
            flame.visible = false;
            const innerCore = new THREE.Mesh(innerFlameGeo, innerFlameMat);
            innerCore.position.set(0, -0.02, 0);
            flame.add(innerCore);
            const bloom = new THREE.Sprite(bloomSpriteMat.clone());
            bloom.position.set(tx, -1.02, -0.84);
            bloom.scale.set(1.55, 2.05, 1);
            bloom.visible = false;
            // Curved manifold fuel hose connecting core to tank
            const hose = new THREE.CatmullRomCurve3([
              new THREE.Vector3(tx * 0.36, 0.36, -0.76),
              new THREE.Vector3(tx * 0.78, 0.62, -0.92),
              new THREE.Vector3(tx, 0.48, -0.84)
            ]);
            group.add(tank, stripe, bell, flame, bloom, _accMesh(_makeTaperedTubeGeo(hose, 20, 12, () => 0.038), 0x0f172a, { roughness: 0.55, metalness: 0.35 }));
            refs.flames.push(flame);
            refs.bloomSprites.push(bloom);
          });
          animType = 'jetpack';
          break;
        }
      }
      return { group, animType, refs };
    }

    function base64ToArrayBuffer(b64) {
      const bin = atob(b64), len = bin.length, bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    function _makeRoundedTaperedPartGeo(cx, cz, yMin, yMax, hwFn, hdFn, p = 0.36, q = 0.28, segU = 36, segV = 24) {
      const sgnPow = (val, e) => Math.sign(val) * Math.pow(Math.abs(val), e);
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segV; i++) {
        const t = i / segV;
        const phi = -Math.PI / 2 + t * Math.PI;
        const ny = sgnPow(Math.sin(phi), q);
        const rScale = (i === 0 || i === segV) ? 0.0005 : sgnPow(Math.cos(phi), q);
        const v = (ny + 1) * 0.5;
        const y = yMin + v * (yMax - yMin);
        const hw = hwFn(v);
        const hd = hdFn(v);
        for (let j = 0; j <= segU; j++) {
          const u = j / segU;
          const th = u * Math.PI * 2;
          const x = cx + hw * rScale * sgnPow(Math.cos(th), p);
          const z = cz + hd * rScale * sgnPow(Math.sin(th), p);
          pos.push(x, y, z);
          uv.push(u, v);
        }
      }
      const stride = segU + 1;
      for (let i = 0; i < segV; i++) {
        for (let j = 0; j < segU; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = b + 1;
          const d = a + 1;
          // Outward CCW winding: (+Y) x (+Z) = +X at theta=0
          idx.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      // Keep pole normals strictly vertical so cap centers shade with zero pinch
      const nrm = geo.attributes.normal;
      for (let j = 0; j <= segU; j++) {
        nrm.setXYZ(j, 0, -1, 0);
        nrm.setXYZ(segV * stride + j, 0, 1, 0);
      }
      nrm.needsUpdate = true;
      return geo;
    }

    function initR6Assets() {
      // Original stylized rounded vinyl-fighter character profile:
      // Smoothly contoured head (slightly taller crown, soft chin taper, plush cheek curve)
      // while matching r = 0.6012 across the front face zone so face decals and hats sit flush.
      const headCurvePts = [
        [0.00,   1.96],
        [0.34,   1.965],
        [0.49,   1.99],
        [0.575,  2.07],
        [0.598,  2.18],
        [0.6012, 2.24],
        [0.6012, 2.50],
        [0.6012, 2.76],
        [0.6012, 2.84],
        [0.592,  2.93],
        [0.550,  3.02],
        [0.460,  3.085],
        [0.310,  3.112],
        [0.00,   3.118]
      ];
      // Build dedicated curved face decal geometry matching Head_01's exact outer profile (local pivot y=2)
      const headProfile = [
        [0.084, 0.578],
        [0.180, 0.598],
        [0.240, 0.6012],
        [0.760, 0.6012],
        [0.840, 0.6012],
        [0.916, 0.593]
      ];
      const sampleHeadRadius = (y) => {
        if (y <= headProfile[0][0]) return headProfile[0][1];
        for (let i = 0; i < headProfile.length - 1; i++) {
          const [y0, r0] = headProfile[i];
          const [y1, r1] = headProfile[i + 1];
          if (y <= y1) {
            const t = (y - y0) / (y1 - y0);
            return r0 + (r1 - r0) * t;
          }
        }
        return headProfile[headProfile.length - 1][1];
      };
      const fSegX = 20, fSegY = 10;
      const halfAngle = 38 * Math.PI / 180;
      const yTop = 0.90, yBot = 0.11, decalOffset = 0.011;
      const fPos = [], fUv = [], fIdx = [];
      for (let r = 0; r <= fSegY; r++) {
        const vr = r / fSegY; // 0 = top, 1 = bottom
        const ly = yTop + (yBot - yTop) * vr;
        const rad = sampleHeadRadius(ly) + decalOffset;
        for (let c = 0; c <= fSegX; c++) {
          const uc = c / fSegX; // 0 = -X (viewer left), 1 = +X (viewer right)
          const theta = -halfAngle + halfAngle * 2 * uc;
          fPos.push(Math.sin(theta) * rad * 1.005, ly, Math.cos(theta) * rad);
          fUv.push(uc, 1 - vr);
        }
      }
      for (let r = 0; r < fSegY; r++) {
        for (let c = 0; c < fSegX; c++) {
          const a = r * (fSegX + 1) + c;
          const b = (r + 1) * (fSegX + 1) + c;
          const cIdx = b + 1;
          const d = a + 1;
          // Outward (+Z) CCW winding
          fIdx.push(a, b, d, b, cIdx, d);
        }
      }
      sharedFaceGeo = new THREE.BufferGeometry();
      sharedFaceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      sharedFaceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      sharedFaceGeo.setIndex(fIdx);
      sharedFaceGeo.computeVertexNormals();

      // Build smooth, gently rounded original fighter body parts (~15% closer to classic silhouette)
      const headLathe = _makeLathe(headCurvePts, 56);
      const hp = headLathe.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        hp.setX(i, hp.getX(i) * 1.005);
      }
      hp.needsUpdate = true;
      headLathe.computeVertexNormals();

      sharedR6Parts = {
        // Subtle athletic taper with crisp softly rounded edges (back flush at z=-0.50)
        'Torso_00': _makeRoundedTaperedPartGeo(
          0, 0, 0.0, 2.0,
          v => 0.955 + v * 0.055 + 0.008 * Math.sin(v * Math.PI),
          v => 0.492 + 0.008 * Math.sin(v * Math.PI),
          0.25, 0.21, 40, 26
        ),
        // Smooth softly-beveled head close to classic silhouette
        'Head_01': headLathe,
        // Crisp gently rounded arms with subtle shoulder taper
        'Left Arm_02': _makeRoundedTaperedPartGeo(
          1.5, 0, 0.0, 2.0,
          v => 0.465 + v * 0.025 + 0.006 * Math.sin(v * Math.PI),
          v => 0.465 + 0.012 * Math.sin(v * Math.PI),
          0.28, 0.23, 32, 22
        ),
        'Right Arm_03': _makeRoundedTaperedPartGeo(
          -1.5, 0, 0.0, 2.0,
          v => 0.465 + v * 0.025 + 0.006 * Math.sin(v * Math.PI),
          v => 0.465 + 0.012 * Math.sin(v * Math.PI),
          0.28, 0.23, 32, 22
        ),
        // Smooth gently rounded legs with very subtle boot flare
        'Left Leg_04': _makeRoundedTaperedPartGeo(
          0.5, 0, -2.0, 0.0,
          v => 0.49 - v * 0.012 + 0.005 * Math.sin(v * Math.PI),
          v => 0.49 - v * 0.010,
          0.26, 0.21, 32, 22
        ),
        'Right Leg_05': _makeRoundedTaperedPartGeo(
          -0.5, 0, -2.0, 0.0,
          v => 0.49 - v * 0.012 + 0.005 * Math.sin(v * Math.PI),
          v => 0.49 - v * 0.010,
          0.26, 0.21, 32, 22
        )
      };
    }

    // ---------------- Build Original Stylized Duel Blade & Procedural Textures ----------------
    let sharedSwordGeo = null;
    let sharedSwordMat = null;
    let sharedSwordParts = null;

    function _makeBladeTexture() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      // Base honed steel gradient across blade width (bright razor edges -> cool satin mid -> subtle fuller shadow)
      const grad = ctx.createLinearGradient(0, 0, 512, 0);
      grad.addColorStop(0.00, '#eef4fb');
      grad.addColorStop(0.08, '#dbe5f0');
      grad.addColorStop(0.22, '#aab6c6');
      grad.addColorStop(0.42, '#cfd8e3');
      grad.addColorStop(0.50, '#8d99aa');
      grad.addColorStop(0.58, '#cfd8e3');
      grad.addColorStop(0.78, '#aab6c6');
      grad.addColorStop(0.92, '#dbe5f0');
      grad.addColorStop(1.00, '#eef4fb');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle vertical brushed-steel micro grain
      ctx.globalAlpha = 0.09;
      for (let i = 0; i < 180; i++) {
        const x = (i * 29) % 512;
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#334155';
        ctx.fillRect(x, 0, 1 + (i % 2), 512);
      }

      // Delicate wavy Damascus ripple shimmer near center steel
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      for (let k = 0; k < 22; k++) {
        ctx.beginPath();
        const baseY = k * 25;
        for (let x = 0; x <= 512; x += 16) {
          const y = baseY + Math.sin(x * 0.032 + k * 0.7) * 9 + Math.cos(x * 0.015 - k) * 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Crisp specular highlight ridge running along each bevel shoulder
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(42, 0, 10, 512);
      ctx.fillRect(460, 0, 10, 512);
      // Subtle fuller core groove shading along blade lower 72%
      const fGrad = ctx.createLinearGradient(0, 512, 0, 110);
      fGrad.addColorStop(0, 'rgba(30,41,59,0.34)');
      fGrad.addColorStop(0.75, 'rgba(30,41,59,0.20)');
      fGrad.addColorStop(1, 'rgba(30,41,59,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = fGrad;
      ctx.fillRect(236, 110, 40, 402);

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return tex;
    }

    function _makeGripTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#262d38';
      ctx.fillRect(0, 0, 256, 256);

      // Subtle leather grain speckles
      for (let i = 0; i < 420; i++) {
        const x = (i * 73) % 256, y = (i * 41) % 256;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, y, 2, 2);
      }

      // Criss-cross diamond cord wrapping
      const step = 32;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#141821';
      for (let o = -256; o <= 512; o += step) {
        ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + 256, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(o + 256, 0); ctx.lineTo(o, 256); ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      for (let o = -256; o <= 512; o += step) {
        ctx.beginPath(); ctx.moveTo(o - 2, 0); ctx.lineTo(o + 254, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(o + 258, 0); ctx.lineTo(o + 2, 256); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      return tex;
    }

    function _makeSculptedBladeGeo() {
      // High-poly diamond-fuller blade lofted from y=0.84 to sharp tip y=4.22
      // Sharp cutting edges lie along ±Z; sculpted beveled faces & central fuller face ±X.
      const stations = 28;
      // 12-point symmetric cross section around (x=thickness, z=edge width) normalized [-1..1]
      const ringTemplate = [
        [ 0.00,  1.00], // +Z sharp edge
        [ 0.78,  0.42], // +X/+Z bevel shoulder
        [ 0.96,  0.18], // fuller rim
        [ 0.62,  0.00], // fuller trough (+X)
        [ 0.96, -0.18], // fuller rim
        [ 0.78, -0.42], // +X/-Z bevel shoulder
        [ 0.00, -1.00], // -Z sharp edge
        [-0.78, -0.42],
        [-0.96, -0.18],
        [-0.62,  0.00], // fuller trough (-X)
        [-0.96,  0.18],
        [-0.78,  0.42]
      ];
      const m = ringTemplate.length;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= stations; i++) {
        const v = i / stations; // 0 = guard base, 1 = tip
        const y = 0.84 + v * 3.38;
        // Subtle leaf-blade silhouette: slender waist near v=0.22, gentle swell near v=0.68, razor point at v=1
        let wZ, wX;
        if (v < 0.74) {
          const waist = 1 - 0.08 * Math.sin(v * Math.PI * 1.35);
          const swell = 1 + 0.14 * Math.sin(Math.max(0, v - 0.18) / 0.56 * Math.PI);
          wZ = 0.155 * waist * swell;
          wX = 0.088 * (1 - v * 0.18);
        } else {
          const t = (v - 0.74) / 0.26;
          const taper = Math.pow(Math.max(0, 1 - t), 0.78);
          wZ = 0.155 * taper;
          wX = 0.072 * taper;
        }
        // Fade central fuller groove cleanly before the beveled tip
        const fullerDepth = Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.56) / 0.22), 2));
        for (let j = 0; j <= m; j++) {
          const [rx, rz] = ringTemplate[j % m];
          let sx = rx;
          if (Math.abs(rz) < 0.01 && Math.abs(rx) > 0.1) {
            sx = Math.sign(rx) * (0.98 - (0.98 - 0.62) * fullerDepth);
          }
          pos.push(sx * wX, y, rz * wZ);
          uv.push((rz + 1) * 0.5, v);
        }
      }
      const stride = m + 1;
      for (let i = 0; i < stations; i++) {
        for (let j = 0; j < m; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = b + 1;
          const d = a + 1;
          // Outward winding: ring goes +Z -> +X -> -Z -> -X (CCW from +Y looking down -> d x b is outward)
          idx.push(a, d, b, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    function initSwordAsset() {
      const bladeTex = _makeBladeTexture();
      const gripTex = _makeGripTexture();

      const bladeMat = new THREE.MeshStandardMaterial({
        map: bladeTex,
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.88,
        side: THREE.DoubleSide
      });
      const guardMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.28,
        metalness: 0.84
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xd9a441,
        roughness: 0.24,
        metalness: 0.88
      });
      const gripMat = new THREE.MeshStandardMaterial({
        map: gripTex,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.14
      });

      // 1) Sculpted diamond-fuller blade (y: 0.84..4.22)
      const bladeGeo = _makeSculptedBladeGeo();

      // 2) Beveled double-wing crossguard arching slightly toward +Y (along Z edge plane)
      const gShape = new THREE.Shape();
      gShape.moveTo(-0.56, 0.20);
      gShape.quadraticCurveTo(-0.42, 0.04, -0.18, 0.02);
      gShape.lineTo(0, -0.04);
      gShape.lineTo(0.18, 0.02);
      gShape.quadraticCurveTo(0.42, 0.04, 0.56, 0.20);
      gShape.quadraticCurveTo(0.46, 0.25, 0.20, 0.18);
      gShape.lineTo(0, 0.24);
      gShape.lineTo(-0.20, 0.18);
      gShape.quadraticCurveTo(-0.46, 0.25, -0.56, 0.20);
      gShape.closePath();
      const guardGeo = _makeBevelExtrude(gShape, 0.24, 0.045, 24);
      guardGeo.translate(0, 0, -0.12);
      guardGeo.rotateY(Math.PI / 2);

      // 3) Beveled diamond ricasso collar hugging base of blade
      const collarGeo = _makeLathe([
        [0.0, 0.0], [0.22, 0.0], [0.25, 0.07], [0.20, 0.16], [0.16, 0.20], [0.0, 0.20]
      ], 20);

      // 4) Ergonomic slightly contoured oval grip handle (y: -0.32..0.60)
      const gripPts = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const y = -0.32 + t * 0.92;
        const swell = 0.105 + 0.018 * Math.sin(t * Math.PI) + (i % 2 === 0 ? 0.006 : 0);
        gripPts.push([swell, y]);
      }
      const gripGeo = _makeLathe(gripPts, 24);

      // 5) Brass grip ferrule rings + chamfered octagonal pommel with recessed end-cap
      const ringGeo = new THREE.TorusGeometry(0.118, 0.022, 12, 24);
      ringGeo.rotateX(Math.PI / 2);
      const pommelGeo = _makeLathe([
        [0.0, -0.60], [0.10, -0.59], [0.18, -0.52], [0.20, -0.44],
        [0.16, -0.36], [0.115, -0.31], [0.0, -0.31]
      ], 16);

      sharedSwordGeo = bladeGeo;
      sharedSwordMat = bladeMat;
      sharedSwordParts = [
        { geo: bladeGeo, mat: bladeMat, pos: [0, 0, 0], scale: [1, 1, 1] },
        { geo: guardGeo, mat: guardMat, pos: [0, 0.62, 0], scale: [1, 1, 1] },
        { geo: collarGeo, mat: trimMat, pos: [0, 0.72, 0], scale: [0.68, 1, 1.08] },
        { geo: gripGeo, mat: gripMat, pos: [0, 0, 0], scale: [0.88, 1, 1.18] },
        { geo: ringGeo, mat: trimMat, pos: [0, 0.56, 0], scale: [0.88, 1, 1.18] },
        { geo: ringGeo, mat: trimMat, pos: [0, -0.31, 0], scale: [0.88, 1, 1.18] },
        { geo: pommelGeo, mat: trimMat, pos: [0, 0, 0], scale: [0.88, 1, 1.14] }
      ];
    }

    // ---------------- Classic Roblox R6 Facial Expression Renderer (Separate Transparent Decal) ----------------
    // Proportions matched directly to the classic Roblox R6 head atlas (eyes ~±11°, 0.17u tall; smile ~±21°, 18px bold stroke).
    // Coordinates live in [-128..+128] scaled 2x onto a crisp 512x512 transparent canvas mapped onto sharedFaceGeo.
    function drawFaceExpression(ctx, expr) {
      ctx.save();
      ctx.scale(2, 2);
      ctx.translate(128, 128);

      const ink = '#111114';
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawEyeOval = (x, y, rx = 13, ry = 26) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      const drawBrow = (x1, y1, x2, y2, w = 13) => {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      };
      // Classic bold sweeping Roblox smile (corners y=30, bottom dipping to y=88)
      const drawSmileCurve = (leftX = -68, rightX = 68, topY = 30, ctrlY = 148, w = 18) => {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(leftX, topY);
        ctx.quadraticCurveTo(0, ctrlY, rightX, topY);
        ctx.stroke();
      };

      switch (expr) {
        case 'blink': {
          ctx.lineWidth = 15;
          [-39, 39].forEach(ex => {
            ctx.beginPath();
            ctx.moveTo(ex - 18, -52);
            ctx.lineTo(ex + 18, -52);
            ctx.stroke();
          });
          drawSmileCurve(-66, 66, 30, 142, 17);
          break;
        }
        case 'grin': {
          drawEyeOval(-39, -56, 13, 25);
          drawEyeOval(39, -56, 13, 25);
          // Classic wide toothy Roblox grin
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.moveTo(-72, 22);
          ctx.quadraticCurveTo(0, 152, 72, 22);
          ctx.quadraticCurveTo(0, 34, -72, 22);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Tooth divider
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(-60, 48);
          ctx.quadraticCurveTo(0, 82, 60, 48);
          ctx.stroke();
          break;
        }
        case 'cool': {
          // Iconic chunky Roblox sunglasses
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-86, -84, 76, 52);
          ctx.fillRect(10, -84, 76, 52);
          ctx.fillRect(-16, -74, 32, 15);
          // Crisp glass sheen stripes
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.beginPath();
          ctx.moveTo(-76, -80); ctx.lineTo(-48, -80); ctx.lineTo(-76, -36); ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(20, -80); ctx.lineTo(48, -80); ctx.lineTo(20, -36); ctx.closePath(); ctx.fill();
          // Cool wide smirk
          ctx.strokeStyle = ink;
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(-54, 62);
          ctx.quadraticCurveTo(18, 92, 64, 30);
          ctx.stroke();
          break;
        }
        case 'wink': {
          drawEyeOval(-39, -56, 13, 26);
          // Playful bold ^ wink
          ctx.lineWidth = 15;
          ctx.beginPath();
          ctx.arc(39, -40, 21, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
          drawSmileCurve(-68, 68, 30, 146, 18);
          break;
        }
        case 'smug': {
          drawEyeOval(-39, -52, 13, 21);
          drawEyeOval(39, -52, 13, 21);
          drawBrow(-64, -88, -16, -78, 12);
          drawBrow(16, -78, 66, -98, 12);
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(-56, 58);
          ctx.quadraticCurveTo(18, 92, 66, 26);
          ctx.stroke();
          break;
        }
        case 'angry': {
          drawEyeOval(-39, -46, 14, 21);
          drawEyeOval(39, -46, 14, 21);
          drawBrow(-68, -86, -12, -58, 15);
          drawBrow(68, -86, 12, -58, 15);
          // Classic gritted angry teeth
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.moveTo(-64, 78);
          ctx.quadraticCurveTo(0, 14, 64, 78);
          ctx.quadraticCurveTo(0, 88, -64, 78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(-28, 52); ctx.lineTo(-28, 82);
          ctx.moveTo(0, 44);   ctx.lineTo(0, 82);
          ctx.moveTo(28, 52);  ctx.lineTo(28, 82);
          ctx.stroke();
          break;
        }
        case 'surprised': {
          drawEyeOval(-39, -54, 15, 29);
          drawEyeOval(39, -54, 15, 29);
          drawBrow(-62, -96, -20, -100, 11);
          drawBrow(20, -100, 62, -96, 11);
          // Bold open O mouth
          ctx.fillStyle = '#2b1318';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.ellipse(0, 56, 28, 38, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'happy': {
          // Joyful bold ^ ^ curved eyes
          ctx.lineWidth = 15;
          [-39, 39].forEach(ex => {
            ctx.beginPath();
            ctx.arc(ex, -38, 22, Math.PI * 1.12, Math.PI * 1.88);
            ctx.stroke();
          });
          // Soft rosy cheeks
          ctx.fillStyle = 'rgba(244, 63, 94, 0.36)';
          ctx.beginPath(); ctx.ellipse(-70, -4, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(70, -4, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
          // Big happy open mouth
          ctx.fillStyle = '#991b1b';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.moveTo(-68, 22);
          ctx.quadraticCurveTo(0, 152, 68, 22);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'sleepy': {
          // Droopy half-closed lids
          ctx.lineWidth = 15;
          [-39, 39].forEach(ex => {
            ctx.beginPath();
            ctx.arc(ex, -56, 20, Math.PI * 0.12, Math.PI * 0.88);
            ctx.stroke();
          });
          // Little yawny mouth
          ctx.fillStyle = '#2b1318';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.ellipse(0, 56, 18, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'hurt': {
          // Classic bold > < wince eyes
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(-62, -78); ctx.lineTo(-22, -52); ctx.lineTo(-62, -26);
          ctx.moveTo(62, -78);  ctx.lineTo(22, -52);  ctx.lineTo(62, -26);
          ctx.stroke();
          // Bold wavy grimace mouth
          ctx.lineWidth = 15;
          ctx.beginPath();
          ctx.moveTo(-62, 56);
          ctx.quadraticCurveTo(-31, 28, 0, 56);
          ctx.quadraticCurveTo(31, 84, 62, 56);
          ctx.stroke();
          break;
        }
        case 'ko': {
          // Classic bold X X knocked-out eyes
          ctx.lineWidth = 16;
          [-39, 39].forEach(ex => {
            ctx.beginPath();
            ctx.moveTo(ex - 20, -76); ctx.lineTo(ex + 20, -32);
            ctx.moveTo(ex + 20, -76); ctx.lineTo(ex - 20, -32);
            ctx.stroke();
          });
          ctx.fillStyle = '#2b1318';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.ellipse(0, 58, 32, 26, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'frozen': {
          // Wide worried eyes + chattering icy teeth
          drawEyeOval(-39, -52, 14, 24);
          drawEyeOval(39, -52, 14, 24);
          drawBrow(-64, -84, -22, -96, 12);
          drawBrow(22, -96, 64, -84, 12);
          ctx.fillStyle = '#e0f2fe';
          ctx.strokeStyle = '#0c4a6e';
          ctx.lineWidth = 11;
          ctx.fillRect(-56, 36, 112, 42);
          ctx.strokeRect(-56, 36, 112, 42);
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(-28, 36); ctx.lineTo(-28, 78);
          ctx.moveTo(0, 36);   ctx.lineTo(0, 78);
          ctx.moveTo(28, 36);  ctx.lineTo(28, 78);
          ctx.stroke();
          break;
        }
        default: {
          // Exact classic authentic Roblox smile
          drawEyeOval(-39, -56, 13, 26);
          drawEyeOval(39, -56, 13, 26);
          drawSmileCurve(-68, 68, 30, 148, 18);
          break;
        }
      }
      ctx.restore();
    }

    function getFaceTexture(expression = 'smile') {
      const expr = VALID_FACES.has(expression) ? expression : 'smile';
      if (_faceTexCache.has(expr)) return _faceTexCache.get(expr);

      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      drawFaceExpression(ctx, expr);

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      _faceTexCache.set(expr, tex);
      return tex;
    }

    function createR6RigInstance(look) {
      const initialFace = VALID_FACES.has(look.face) ? look.face : 'smile';
      const initialHeadHex = (typeof look.head === 'number') ? look.head : 0xfcd5b5;
      const mats = {
        head: new THREE.MeshStandardMaterial({ color: initialHeadHex, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        torso: new THREE.MeshStandardMaterial({ color: look.torso, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        leftArm: new THREE.MeshStandardMaterial({ color: look.leftArm, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        rightArm: new THREE.MeshStandardMaterial({ color: look.rightArm, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        leftLeg: new THREE.MeshStandardMaterial({ color: look.leftLeg, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        rightLeg: new THREE.MeshStandardMaterial({ color: look.rightLeg, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide })
      };
      // Separate transparent face decal material (never baked into the 3D head mesh)
      const faceMat = new THREE.MeshStandardMaterial({
        map: getFaceTexture(initialFace),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        roughness: 0.52,
        metalness: 0.02,
        side: THREE.FrontSide
      });
      function makePart(name, pivot, mat) {
        const g = new THREE.Group();
        g.position.set(pivot[0], pivot[1], pivot[2]);
        const geo = sharedR6Parts[name].clone();
        geo.translate(-pivot[0], -pivot[1], -pivot[2]);
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true; m.receiveShadow = false;
        g.add(m);
        return g;
      }
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      bodyPivot.position.set(0, 2.0, 0);
      root.add(bodyPivot);

      const torso = makePart('Torso_00', [0,1,0], mats.torso);
      const head = makePart('Head_01', [0,2,0], mats.head);
      const leftArm = makePart('Left Arm_02', [1.5,1.5,0], mats.leftArm);
      const rightArm = makePart('Right Arm_03', [-1.5,1.5,0], mats.rightArm);
      const leftLeg = makePart('Left Leg_04', [0.5,0,0], mats.leftLeg);
      const rightLeg = makePart('Right Leg_05', [-0.5,0,0], mats.rightLeg);

      head.position.set(0, 1.0, 0);
      // Separate 3D face decal mesh mounted cleanly in front of the blank R6 head
      const faceMesh = new THREE.Mesh(sharedFaceGeo, faceMat);
      faceMesh.castShadow = false;
      faceMesh.receiveShadow = false;
      faceMesh.renderOrder = 1;
      head.add(faceMesh);

      // Dedicated accessory anchor groups on head (hats) and torso (back items)
      const hatGroup = new THREE.Group();
      const backGroup = new THREE.Group();
      head.add(hatGroup);
      torso.add(backGroup);

      leftArm.position.set(1.5, 0.5, 0);
      rightArm.position.set(-1.5, 0.5, 0);
      torso.add(head, leftArm, rightArm);
      bodyPivot.add(torso, leftLeg, rightLeg);

      // Mount original sculpted duel blade centered in the right hand grip
      const swordPivot = new THREE.Group();
      swordPivot.position.set(0, -1.32, 0.08);
      swordPivot.rotation.order = 'XYZ';
      swordPivot.rotation.set(Math.PI / 2, 0, 0);
      const swordGroup = new THREE.Group();
      const swordMeshes = [];
      for (let spi = 0; spi < sharedSwordParts.length; spi++) {
        const sp = sharedSwordParts[spi];
        const sm = new THREE.Mesh(sp.geo, sp.mat);
        sm.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
        sm.scale.set(sp.scale[0], sp.scale[1], sp.scale[2]);
        sm.castShadow = true;
        sm.userData.isSharedSword = true;
        sm.userData.swordSlot = spi === 0 ? 'blade' : (spi === 1 ? 'guard' : (spi === 3 ? 'grip' : 'trim'));
        swordGroup.add(sm);
        swordMeshes.push(sm);
      }
      swordPivot.add(swordGroup);
      swordPivot.visible = false;
      rightArm.add(swordPivot);

      const partGeos = [];
      const trackGeo = (g) => {
        g.traverse(obj => {
          if (obj.isMesh && obj.geometry && obj.geometry !== sharedSwordGeo && !obj.userData.isSharedSword) {
            partGeos.push(obj.geometry);
          }
        });
      };
      [torso, head, leftArm, rightArm, leftLeg, rightLeg].forEach(trackGeo);

      let currentHeadHex = initialHeadHex;
      let currentFace = initialFace;
      let currentHat = 'none';
      let currentBack = 'none';
      let currentWeapon = 'classic';
      let hatAnim = null;
      let backAnim = null;

      const applyFaceTexture = (hex, face) => {
        if (typeof hex === 'number') {
          currentHeadHex = hex;
          mats.head.color.setHex(currentHeadHex);
        }
        const nextFace = VALID_FACES.has(face) ? face : 'smile';
        if (nextFace !== currentFace || !faceMat.map) {
          currentFace = nextFace;
          faceMat.map = getFaceTexture(currentFace);
          faceMat.needsUpdate = true;
        }
      };

      const applyHeadTint = (headHex) => {
        if (typeof headHex === 'number') {
          currentHeadHex = headHex;
          mats.head.color.setHex(currentHeadHex);
        }
      };

      const applyAccessories = (hatId, backId) => {
        const nextHat = VALID_HATS.has(hatId) ? hatId : 'none';
        const nextBack = VALID_BACKS.has(backId) ? backId : 'none';
        if (nextHat !== currentHat) {
          currentHat = nextHat;
          clearAccessoryGroup(hatGroup);
          hatAnim = buildHatAccessory(currentHat);
          if (hatAnim) hatGroup.add(hatAnim.group);
        }
        if (nextBack !== currentBack) {
          currentBack = nextBack;
          clearAccessoryGroup(backGroup);
          backAnim = buildBackAccessory(currentBack);
          if (backAnim) backGroup.add(backAnim.group);
        }
      };

      const applyWeaponSkin = (weaponId) => {
        const nextW = VALID_WEAPONS.has(weaponId) ? weaponId : 'classic';
        if (nextW === currentWeapon && swordMeshes[0] && swordMeshes[0].material !== sharedSwordParts[0].mat) return;
        currentWeapon = nextW;
        const wMats = _getWeaponMats(nextW);
        for (let i = 0; i < swordMeshes.length; i++) {
          swordMeshes[i].material = wMats[swordMeshes[i].userData.swordSlot] || wMats.trim;
        }
      };

      applyAccessories(look.hat || 'none', look.back || 'none');
      applyWeaponSkin(look.weapon || 'classic');

      const dispose = () => {
        Object.values(mats).forEach(m => m.dispose());
        faceMat.dispose();
        clearAccessoryGroup(hatGroup);
        clearAccessoryGroup(backGroup);
        partGeos.forEach(g => g.dispose());
      };

      return {
        root, bodyPivot, torso, head, faceMesh, faceMat, hatGroup, backGroup,
        leftArm, rightArm, leftLeg, rightLeg, swordPivot, mats,
        applyHeadTint, applyFaceTexture, applyAccessories, applyWeaponSkin,
        getWeapon: () => currentWeapon,
        getHatAnim: () => hatAnim,
        getBackAnim: () => backAnim,
        getHat: () => currentHat,
        getBack: () => currentBack,
        getFace: () => currentFace,
        getHeadHex: () => currentHeadHex,
        dispose
      };
    }


    // ---------------- Revamped Procedural R6 + Sword + Dynamic Face Animation ----------------
    function animateEntityRig(ent, rig, dt) {
      ent.animTime += dt;
      const t = ent.animTime;
      const hSpeed = Math.hypot(ent.vel.x, ent.vel.z);

      let tY = 1.0, tRX = 0, tRY = 0, tRZ = 0;
      let hRX = 0, hRY = 0, hRZ = 0;
      let lAX = 0, lAZ = 0, rAX = -0.25, rAZ = -0.05;
      let lLX = 0, rLX = 0, flipX = 0;
      let swRX = Math.PI / 2;
      let hitShakeX = 0;

      // Determine reactive facial expression automatically from state (falls back to chosen base face + natural blink)
      let desiredFace = (ent.face && VALID_FACES.has(ent.face)) ? ent.face : 'smile';
      if (ent.alive === false) {
        desiredFace = 'ko';
      } else if (ent.frozen) {
        desiredFace = 'frozen';
      } else if (ent.hitFlash > 0) {
        desiredFace = 'hurt';
      } else if (ent.attackType === 'lunge' || ent.attackType === 'slash') {
        desiredFace = 'angry';
      } else if (ent.emote === 'wave' || ent.emote === 'dance' || ent.emote === 'flip') {
        desiredFace = 'happy';
      } else if (!ent.grounded && !ent.flying && !ent.climbing && ent.vel.y < -42) {
        desiredFace = 'surprised';
      } else if (!ent.flying && desiredFace !== 'cool' && desiredFace !== 'wink' && desiredFace !== 'sleepy') {
        // Subtle natural eye blink every ~4.2s
        const blinkCycle = ((t + (ent.blinkOffset || 0)) % 4.2);
        if (blinkCycle > 4.06) desiredFace = 'blink';
      }
      if (rig.applyFaceTexture && rig.getFace() !== desiredFace) {
        rig.applyFaceTexture(rig.getHeadHex(), desiredFace);
      }

      if (ent.frozen) {
        // Shivering frozen pose
        hitShakeX = Math.sin(t * 54) * 0.045;
        tRX = 0.04;
        lAX = -0.45; lAZ = 0.14;
        rAX = -0.45; rAZ = -0.14;
        lLX = 0.06; rLX = -0.06;
      } else if (ent.emote === 'flip') {
        ent.emoteTimer += dt;
        const p = Math.min(1, ent.emoteTimer / 0.72);
        // Smooth eased tuck-and-spin frontflip
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        flipX = -eased * Math.PI * 2;
        const tuck = Math.sin(p * Math.PI);
        lAX = -1.6 - tuck * 1.1; rAX = -1.6 - tuck * 1.1;
        lLX = 0.35 + tuck * 0.55; rLX = 0.35 + tuck * 0.55;
        tY = 1.0 + tuck * 0.25;
        if (p >= 1) { ent.emote = null; if (ent === player) updateEmoteButtons(); }
      } else if (ent.emote === 'wave') {
        const w = Math.sin(t * 11.5);
        tY = 1.0 + Math.abs(Math.sin(t * 5.75)) * 0.06;
        tRZ = -0.09 + w * 0.03;
        tRY = 0.12;
        rAX = -2.92; rAZ = -0.36 + w * 0.38;
        lAX = 0.08; lAZ = 0.18;
        hRZ = 0.12; hRY = -0.12;
      } else if (ent.emote === 'dance') {
        const beat = t * 9.8;
        const half = beat * 0.5;
        tY = 1.0 + Math.abs(Math.sin(beat)) * 0.32;
        tRY = Math.sin(half) * 0.42;
        tRZ = Math.cos(half) * 0.14;
        tRX = Math.sin(beat) * 0.08;
        hRY = -tRY * 0.8;
        hRZ = -tRZ * 0.7;
        hRX = Math.sin(beat) * 0.1;
        lAX = -1.55 + Math.sin(beat) * 1.05;
        rAX = -1.55 - Math.sin(beat) * 1.05;
        lAZ = 0.28 + Math.cos(half) * 0.2;
        rAZ = -0.28 + Math.cos(half) * 0.2;
        lLX = Math.sin(beat) * 0.48;
        rLX = -lLX;
      } else {
        const equipped = false; // unarmed locomotion (no sword)
        if (ent.flying) {
          // Heroic hover-to-Superman flight pose
          const flySpd = ent.flySpeed || 56;
          const speedRatio = Math.min(1, hSpeed / flySpd);
          const hover = Math.sin(t * 3.4) * 0.24 * (1 - speedRatio * 0.75);
          const tilt = (ent.flyPitch !== undefined ? ent.flyPitch : speedRatio * 0.88);
          tY = 1.0 + hover;
          tRX = 0.16 + tilt * 0.98;
          tRZ = (ent.turnBank || 0) * 1.6;
          lAX = 0.32 + speedRatio * 0.62;
          rAX = equipped ? (-Math.PI / 2 + speedRatio * 0.38) : (0.32 + speedRatio * 0.62);
          lAZ = 0.48 - speedRatio * 0.32;
          rAZ = equipped ? -0.14 : (-0.48 + speedRatio * 0.32);
          lLX = 0.26 + speedRatio * 0.42 + Math.sin(t * 2.8) * 0.07;
          rLX = 0.18 + speedRatio * 0.42 - Math.sin(t * 2.8) * 0.07;
          hRX = -tilt * 0.72;
        } else if (ent.climbing) {
          const climbSpd = Math.abs(ent.vel.y);
          if (climbSpd > 0.5) ent.climbPhase += dt * 11.2;
          const cp = ent.climbPhase;
          lAX = -2.48 + Math.sin(cp) * 0.58;
          rAX = -2.48 - Math.sin(cp) * 0.58;
          lAZ = 0.14; rAZ = -0.14;
          lLX = -Math.sin(cp) * 0.58;
          rLX = Math.sin(cp) * 0.58;
          tRX = 0.14;
          tRZ = Math.sin(cp) * 0.06;
          hRX = ent.vel.y > 0.5 ? -0.25 : ent.vel.y < -0.5 ? 0.2 : 0;
        } else if (!ent.grounded) {
          const rising = ent.vel.y > 4;
          const fastFall = ent.vel.y < -42;
          const flail = fastFall ? Math.sin(t * 14) * 0.22 : 0;
          lAX = rising ? -2.95 : (-Math.PI + flail * 0.7);
          rAX = equipped ? (-Math.PI / 2 - (rising ? 0.18 : 0)) : (-Math.PI - flail * 0.7);
          lAZ = 0.16 + (fastFall ? 0.25 : 0);
          rAZ = equipped ? -0.05 : (-0.16 - (fastFall ? 0.25 : 0));
          lLX = rising ? -0.18 : (0.14 + flail);
          rLX = rising ? 0.22 : (-0.08 - flail);
          tRX = rising ? -0.08 : (fastFall ? 0.14 : 0.04);
          hRX = rising ? -0.12 : 0.08;
        } else if (hSpeed > 0.7) {
          const baseWalk = ent.walkSpeed || 16;
          const isRunning = Boolean(ent.sprinting) || hSpeed > baseWalk * 1.28;
          const targetRun = isRunning ? 1 : 0;
          ent.runBlend = (ent.runBlend || 0) + (targetRun - (ent.runBlend || 0)) * (1 - Math.exp(-10 * dt));
          const rb = ent.runBlend;

          const sn = Math.min(1.8, hSpeed / 14.5);
          const walkRate = 8.8 * sn + 1.5;
          const runRate = Math.min(17.2, 11.8 + hSpeed * 0.14);
          ent.walkPhase += dt * THREE.MathUtils.lerp(walkRate, runRate, rb);
          const w = ent.walkPhase;
          const wAmp = 0.78 * Math.min(1.4, sn);

          // Classic walk pose
          const wLLX = -Math.sin(w) * wAmp;
          const wRLX = Math.sin(w) * wAmp;
          const wLAX = Math.sin(w - 0.2) * wAmp * 1.08;
          const wRAX = equipped ? (-Math.PI / 2 + Math.sin(w - 0.2) * 0.11 * sn) : (-Math.sin(w - 0.2) * wAmp * 1.08);
          const wLAZ = equipped ? 0.14 : 0.1;
          const wRAZ = equipped ? -0.06 : -0.1;
          const wSwRX = Math.PI / 2 + Math.sin(w) * 0.06;
          const wTY = 1.0 + Math.abs(Math.cos(w)) * 0.17 * Math.min(1.3, sn) - ent.landDip;
          const wTRX = 0.11 * Math.min(1.6, sn);
          const wTRY = Math.sin(w) * 0.11;
          const wTRZ = (ent.turnBank || 0) * 1.15;
          const wHRY = -Math.sin(w - 0.35) * 0.1;
          const wHRX = -0.05 * Math.min(1.2, sn);

          // Heroic action sprint pose (explosive stride, swept-back blade dash, deep lean & shoulder drive)
          const rLLX = -(Math.sin(w) * 1.16 + Math.sin(w * 2) * 0.12);
          const rRLX = Math.sin(w) * 1.16 - Math.sin(w * 2) * 0.12;
          const rLAX = equipped
            ? (-0.28 + Math.sin(w - 0.22) * 1.08)
            : (Math.sin(w - 0.22) * 1.24 - 0.18);
          const rRAX = equipped
            ? (0.50 + Math.sin(w) * 0.12)
            : (-Math.sin(w - 0.22) * 1.24 - 0.18);
          const rLAZ = equipped ? (0.24 - Math.max(0, -Math.sin(w - 0.22)) * 0.14) : 0.18;
          const rRAZ = equipped ? (-0.32 + Math.cos(w) * 0.04) : -0.18;
          const rSwRX = -Math.PI * 0.62 + Math.sin(w * 2) * 0.04;
          const rTY = 0.96 + Math.abs(Math.sin(w)) * 0.26 - ent.landDip;
          const rTRX = 0.36 + Math.cos(w * 2) * 0.04;
          const rTRY = Math.sin(w) * 0.22;
          const rTRZ = (ent.turnBank || 0) * 1.9 + Math.cos(w) * 0.06;
          const rHRY = -rTRY * 0.72;
          const rHRX = -rTRX * 0.80;
          const rHRZ = -rTRZ * 0.45;

          lLX = THREE.MathUtils.lerp(wLLX, rLLX, rb);
          rLX = THREE.MathUtils.lerp(wRLX, rRLX, rb);
          lAX = THREE.MathUtils.lerp(wLAX, rLAX, rb);
          rAX = THREE.MathUtils.lerp(wRAX, rRAX, rb);
          lAZ = THREE.MathUtils.lerp(wLAZ, rLAZ, rb);
          rAZ = THREE.MathUtils.lerp(wRAZ, rRAZ, rb);
          swRX = THREE.MathUtils.lerp(wSwRX, rSwRX, rb);
          tY = THREE.MathUtils.lerp(wTY, rTY, rb);
          tRX = THREE.MathUtils.lerp(wTRX, rTRX, rb);
          tRY = THREE.MathUtils.lerp(wTRY, rTRY, rb);
          tRZ = THREE.MathUtils.lerp(wTRZ, rTRZ, rb);
          hRY = THREE.MathUtils.lerp(wHRY, rHRY, rb);
          hRX = THREE.MathUtils.lerp(wHRX, rHRX, rb);
          hRZ = THREE.MathUtils.lerp(0, rHRZ, rb);

          // Kick up alternating foot-strike dust puffs while actively sprinting
          const stepSin = Math.sin(w);
          const stepSign = stepSin >= 0 ? 1 : -1;
          if (ent.lastStepSign !== undefined && stepSign !== ent.lastStepSign && rb > 0.55 && typeof spawnRunPuff === 'function') {
            spawnRunPuff(ent.pos, ent.yaw, stepSign);
          }
          ent.lastStepSign = stepSign;
        } else {
          ent.runBlend = (ent.runBlend || 0) * Math.max(0, 1 - 10 * dt);
          // Alive breathing idle stance
          const breath = Math.sin(t * 2.5);
          tY = 1.0 + breath * 0.055 - ent.landDip;
          tRX = breath * 0.02;
          if (equipped) {
            rAX = -Math.PI / 2 + breath * 0.05;
            rAZ = -0.06;
            lAX = -breath * 0.04;
            lAZ = 0.1 + breath * 0.02;
            swRX = Math.PI / 2 + breath * 0.03;
          } else {
            rAX = breath * 0.045;
            lAX = -breath * 0.045;
            lAZ = 0.08 + breath * 0.02;
            rAZ = -0.08 - breath * 0.02;
          }
          hRY = Math.sin(t * 0.85) * 0.18;
          hRX = Math.sin(t * 1.3) * 0.04;
        }

        // Hit recoil snap
        if (ent.hitFlash > 0) {
          tRX -= 0.18;
          hRX -= 0.12;
        }

        // 5-phase punchy Sword Combat Animation
        const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
        const easeInOutQuart = x => x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
        if (ent.attackType === 'slash') {
          ent.attackTimer += dt;
          const p = Math.min(1, ent.attackTimer / 0.32);
          const backhand = ((ent.comboStep || 0) % 2 === 1);
          const dir = backhand ? -1 : 1;

          if (p >= 0.22 && !ent.swingVfxFired) {
            ent.swingVfxFired = true;
            spawnSlashArc(ent.pos, ent.yaw, false, ent.comboStep || 0, rig.getWeapon ? rig.getWeapon() : 'classic');
          }
          if (p >= 0.39 && !ent.sparkVfxFired) {
            ent.sparkVfxFired = true;
            spawnTipSparks(ent.pos, ent.yaw, false, ent.comboStep || 0);
          }

          if (p < 0.22) {
            const w = easeOutCubic(p / 0.22);
            tRY = THREE.MathUtils.lerp(0, -0.46 * dir, w);
            tRX = THREE.MathUtils.lerp(0, -0.08, w);
            hRY = -tRY * 0.7;
            rAX = THREE.MathUtils.lerp(-Math.PI / 2, backhand ? -1.12 : -2.42, w);
            rAZ = THREE.MathUtils.lerp(-0.04, -0.54 * dir, w);
            lAX = THREE.MathUtils.lerp(lAX, -0.55 * dir, w * 0.8);
            swRX = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.38, w);
          } else if (p < 0.52) {
            const a = (p - 0.22) / 0.30;
            const s = easeInOutQuart(a);
            const torsoLead = easeOutCubic(Math.min(1, a * 1.25));
            tRY = THREE.MathUtils.lerp(-0.46 * dir, 0.52 * dir, torsoLead);
            tRX = THREE.MathUtils.lerp(-0.08, 0.2, torsoLead);
            hRY = -tRY * 0.75;
            rAX = THREE.MathUtils.lerp(backhand ? -1.12 : -2.42, backhand ? -2.08 : -0.62, s);
            rAZ = THREE.MathUtils.lerp(-0.54 * dir, 0.58 * dir, s);
            lAX = THREE.MathUtils.lerp(-0.55 * dir, 0.52 * dir, s);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.38, Math.PI * 0.9, easeOutCubic(a));
          } else if (p < 0.74) {
            const f = easeOutCubic((p - 0.52) / 0.22);
            tRY = THREE.MathUtils.lerp(0.52 * dir, 0.58 * dir, f);
            tRX = THREE.MathUtils.lerp(0.2, 0.14, f);
            hRY = -tRY * 0.75;
            rAX = THREE.MathUtils.lerp(backhand ? -2.08 : -0.62, backhand ? -2.2 : -0.54, f);
            rAZ = THREE.MathUtils.lerp(0.58 * dir, 0.66 * dir, f);
            lAX = THREE.MathUtils.lerp(0.52 * dir, 0.56 * dir, f);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.9, Math.PI * 0.94, f);
          } else {
            const r = easeOutCubic((p - 0.74) / 0.26);
            tRY = THREE.MathUtils.lerp(0.58 * dir, 0, r);
            tRX = THREE.MathUtils.lerp(0.14, 0, r);
            hRY = -tRY * 0.6;
            rAX = THREE.MathUtils.lerp(backhand ? -2.2 : -0.54, -Math.PI / 2, r);
            rAZ = THREE.MathUtils.lerp(0.66 * dir, -0.05, r);
            lAX = THREE.MathUtils.lerp(0.56 * dir, lAX, r);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.94, Math.PI / 2, r);
          }
          if (p >= 1) ent.attackType = null;
        } else if (ent.attackType === 'lunge') {
          ent.attackTimer += dt;
          const p = Math.min(1, ent.attackTimer / 0.38);

          if (p >= 0.20 && !ent.swingVfxFired) {
            ent.swingVfxFired = true;
            spawnSlashArc(ent.pos, ent.yaw, true, 0, rig.getWeapon ? rig.getWeapon() : 'classic');
          }
          if (p >= 0.30 && !ent.sparkVfxFired) {
            ent.sparkVfxFired = true;
            spawnTipSparks(ent.pos, ent.yaw, true, 0);
          }

          if (p < 0.20) {
            const w = easeOutCubic(p / 0.20);
            tRY = THREE.MathUtils.lerp(0, -0.32, w);
            tRX = THREE.MathUtils.lerp(0, -0.1, w);
            hRY = -tRY * 0.7;
            rAX = THREE.MathUtils.lerp(-Math.PI / 2, -1.08, w);
            rAZ = THREE.MathUtils.lerp(-0.04, -0.28, w);
            lAX = THREE.MathUtils.lerp(lAX, -0.62, w);
            swRX = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.85, w);
          } else if (p < 0.50) {
            const a = easeOutCubic((p - 0.20) / 0.30);
            tRY = THREE.MathUtils.lerp(-0.32, 0.24, a);
            tRX = THREE.MathUtils.lerp(-0.1, 0.32, a);
            hRY = -tRY * 0.7;
            hRX = -0.2;
            rAX = THREE.MathUtils.lerp(-1.08, -Math.PI / 2, a);
            rAZ = THREE.MathUtils.lerp(-0.28, -0.02, a);
            lAX = THREE.MathUtils.lerp(-0.62, 0.78, a);
            lLX = THREE.MathUtils.lerp(lLX, 0.32, a);
            rLX = THREE.MathUtils.lerp(rLX, -0.24, a);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.85, Math.PI, a);
          } else if (p < 0.76) {
            const f = (p - 0.50) / 0.26;
            tRY = THREE.MathUtils.lerp(0.24, 0.14, f);
            tRX = THREE.MathUtils.lerp(0.32, 0.22, f);
            hRY = -tRY * 0.7;
            hRX = -0.14;
            rAX = -Math.PI / 2 + Math.sin(f * Math.PI) * 0.05;
            rAZ = -0.02;
            lAX = THREE.MathUtils.lerp(0.78, 0.56, f);
            swRX = Math.PI;
          } else {
            const r = easeOutCubic((p - 0.76) / 0.24);
            tRY = THREE.MathUtils.lerp(0.14, 0, r);
            tRX = THREE.MathUtils.lerp(0.22, 0, r);
            rAX = -Math.PI / 2;
            rAZ = -0.05;
            lAX = THREE.MathUtils.lerp(0.56, lAX, r);
            swRX = THREE.MathUtils.lerp(Math.PI, Math.PI / 2, r);
          }
          if (p >= 1) ent.attackType = null;
        }
      }

      // Dynamic camera-driven head & spine look-at (local player only; head leads, spine follows)
      let lookSpineYaw = 0, lookSpinePitch = 0, lookHeadYaw = 0, lookHeadPitch = 0;
      if (ent === player && typeof camState !== 'undefined' && !ent.frozen && !ent.climbing && ent.emote !== 'flip') {
        const lookYaw = camState.yaw + Math.PI;
        let diffYaw = Math.atan2(Math.sin(lookYaw - (ent.yaw || 0)), Math.cos(lookYaw - (ent.yaw || 0)));
        const absDiff = Math.abs(diffYaw);
        // Fade smoothly back to neutral when orbiting in front of the character so the neck never snaps backward
        const frontFade = absDiff <= 1.65 ? 1 : Math.max(0, 1 - (absDiff - 1.65) / 0.95);
        const attackWeight = ent.attackType ? 0.35 : 1.0;
        const emoteWeight = ent.emote ? 0.35 : 1.0;
        const w = frontFade * attackWeight * emoteWeight;

        const clampedYaw = THREE.MathUtils.clamp(diffYaw, -1.25, 1.25);
        const clampedPitch = THREE.MathUtils.clamp((camState.pitch || 0) - 0.14, -0.85, 0.85);

        // Spine takes ~35% of yaw and ~28% of pitch; head takes the remaining ~65% / ~72%
        lookSpineYaw   = THREE.MathUtils.clamp(clampedYaw * 0.35 * w, -0.44, 0.44);
        lookSpinePitch = THREE.MathUtils.clamp(clampedPitch * 0.28 * w, -0.26, 0.26);
        lookHeadYaw    = THREE.MathUtils.clamp(clampedYaw * 0.65 * w, -0.78, 0.78);
        lookHeadPitch  = THREE.MathUtils.clamp(clampedPitch * 0.72 * w, -0.62, 0.62);

        tRY += lookSpineYaw;
        tRX += lookSpinePitch;
        tRZ -= lookSpineYaw * 0.08;
        hRY += lookHeadYaw;
        hRX += lookHeadPitch;
        hRZ -= lookHeadYaw * 0.09;
      }

      // Frame-rate-independent exponential smoothing (consistent at 30/60/120/240 Hz)
      ent.squash += (1 - ent.squash) * (1 - Math.exp(-13 * dt));
      ent.landDip += (0 - ent.landDip) * (1 - Math.exp(-11 * dt));

      const la = 1 - Math.exp(-(ent.attackType ? 34 : 18) * dt);
      const spineLa = 1 - Math.exp(-(ent.attackType ? 28 : 10) * dt);
      rig.bodyPivot.rotation.x = ent.emote === 'flip' ? flipX : THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0, la);
      rig.torso.position.y = THREE.MathUtils.lerp(rig.torso.position.y, tY, la);
      rig.torso.position.x = hitShakeX;
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, tRX, spineLa);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, tRY, spineLa);
      rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, tRZ, spineLa);
      rig.head.rotation.set(
        THREE.MathUtils.lerp(rig.head.rotation.x, hRX, la),
        THREE.MathUtils.lerp(rig.head.rotation.y, hRY, la),
        THREE.MathUtils.lerp(rig.head.rotation.z, hRZ, la)
      );
      rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, lAX, la);
      rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, lAZ, la);
      rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, rAX, la);
      rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, rAZ, la);
      rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, lLX, la);
      rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, rLX, la);
      rig.swordPivot.rotation.x = THREE.MathUtils.lerp(rig.swordPivot.rotation.x, swRX, la);

      // Hit flash / frozen emissive pulse
      if (ent.hitFlash > 0) {
        ent.hitFlash -= dt;
        const em = ent.hitFlash > 0 ? 0xffffff : (ent.frozen ? 0x38bdf8 : 0x000000);
        const ei = ent.hitFlash > 0 ? 0.55 : (ent.frozen ? 0.42 : 0);
        Object.values(rig.mats).forEach(m => { m.emissive.setHex(em); m.emissiveIntensity = ei; });
      } else if (ent.frozen) {
        Object.values(rig.mats).forEach(m => { m.emissive.setHex(0x38bdf8); m.emissiveIntensity = 0.42; });
      } else {
        Object.values(rig.mats).forEach(m => {
          if (m.emissiveIntensity !== 0) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; }
        });
      }

      // Dynamic secondary animation for hats & back accessories
      const hatAnim = rig.getHatAnim ? rig.getHatAnim() : null;
      if (hatAnim) {
        if (hatAnim.animType === 'halo' && hatAnim.refs.ring) {
          hatAnim.refs.ring.position.y = 1.42 + Math.sin(t * 2.8) * 0.07;
          hatAnim.refs.ring.rotation.z = t * 0.9;
        } else if (hatAnim.animType === 'bandana' && hatAnim.refs.tails) {
          const flutter = Math.min(0.65, hSpeed * 0.025);
          hatAnim.refs.tails.rotation.x = flutter + Math.sin(t * (5 + hSpeed * 0.45)) * (0.08 + flutter * 0.35);
        }
      }
      const backAnim = rig.getBackAnim ? rig.getBackAnim() : null;
      if (backAnim) {
        if (backAnim.animType === 'cape' && backAnim.refs.pivot) {
          const targetAngle = Math.min(1.05, 0.08 + hSpeed * 0.032 + (ent.flying ? 0.35 : 0) + (!ent.grounded && ent.vel.y < -5 ? 0.3 : 0));
          const wave = Math.sin(t * (4.2 + hSpeed * 0.3)) * (0.04 + Math.min(0.14, hSpeed * 0.008));
          backAnim.refs.pivot.rotation.x = THREE.MathUtils.lerp(backAnim.refs.pivot.rotation.x, targetAngle + wave, 1 - Math.exp(-10 * dt));
        } else if (backAnim.animType === 'wings' && backAnim.refs.leftWing && backAnim.refs.rightWing) {
          const active = ent.flying || !ent.grounded;
          const flap = Math.sin(t * (active ? 9.5 : 2.6)) * (active ? 0.36 : 0.12);
          const baseOpen = ent.flying ? 0.38 : 0.22;
          backAnim.refs.leftWing.rotation.y = baseOpen + flap;
          backAnim.refs.rightWing.rotation.y = -(baseOpen + flap);
        } else if (backAnim.animType === 'jetpack' && backAnim.refs.flames) {
          const thrusting = ent.flying || (!ent.grounded && ent.vel.y > 2);
          backAnim.refs.flames.forEach((f, idx) => {
            f.visible = thrusting;
            const pulse = 0.78 + Math.random() * 0.78;
            if (thrusting) {
              f.scale.set(0.92 + Math.random() * 0.22, pulse, 0.92 + Math.random() * 0.22);
            }
            const b = backAnim.refs.bloomSprites && backAnim.refs.bloomSprites[idx];
            if (b) {
              b.visible = thrusting;
              if (thrusting) {
                b.scale.set(1.45 + pulse * 0.38, 1.85 + pulse * 0.65, 1);
                b.material.opacity = 0.62 + Math.random() * 0.32;
              }
            }
          });
        }
      }

      // Admin invisible ghost translucency for the local admin (remotes are hidden completely)
      if (typeof player !== 'undefined' && ent === player) {
        const wantGhost = Boolean(ent.invisible);
        const wantOp = wantGhost ? 0.32 : 1;
        Object.values(rig.mats).forEach(m => {
          if (m.opacity !== wantOp || m.transparent !== wantGhost) {
            m.transparent = wantGhost;
            m.opacity = wantOp;
            m.needsUpdate = true;
          }
        });
        if (rig.faceMat && rig.faceMat.opacity !== wantOp) {
          rig.faceMat.opacity = wantOp;
        }
        [rig.hatGroup, rig.backGroup].forEach(grp => {
          if (!grp) return;
          grp.traverse(obj => {
            if (obj.material && (obj.material.opacity !== wantOp || obj.material.transparent !== wantGhost)) {
              obj.material.transparent = wantGhost;
              obj.material.opacity = wantOp;
              obj.material.needsUpdate = true;
            }
          });
        });
      }

      rig.root.position.copy(ent.pos);
      rig.root.rotation.y = ent.yaw;
      const sx = 1 / Math.sqrt(ent.squash);
      rig.root.scale.set(sx, ent.squash, sx);
    }


export function createOriginalRig(skin) {
  _ensureAssets();
  const look = {
    head: skin.head,
    torso: skin.torso,
    leftArm: skin.leftArm,
    rightArm: skin.rightArm,
    leftLeg: skin.leftLeg,
    rightLeg: skin.rightLeg,
    face: skin.face || "smile",
    hat: skin.hat || "none",
    back: skin.back || "none",
    weapon: "classic",
  };
  const rig = createR6RigInstance(look);
  if (rig.swordPivot) rig.swordPivot.visible = false;
  if (typeof rig.applyLook === "function") rig.applyLook(look);
  if (typeof rig.setFace === "function") rig.setFace(look.face);
  if (typeof rig.setHat === "function") rig.setHat(look.hat);
  if (typeof rig.setBack === "function") rig.setBack(look.back);

  const ent = {
    pos: { x: 0, y: 0, z: 0 },
    yaw: 0,
    vel: { x: 0, y: 0, z: 0 },
    grounded: true,
    onLadder: false,
    swordEquipped: false,
    face: look.face,
    walkPhase: 0,
    runBlend: 0,
    landDip: 0,
    turnBank: 0,
    animTime: 0,
    swingT: 0,
    attacking: false,
    parrying: false,
    dead: false,
    alive: true,
    frozen: false,
    flying: false,
    climbing: false,
    emote: null,
    attackType: null,
    blinkOffset: 0,
    lastStepSign: 1,
    hp: 100,
    maxHp: 100,
    hitFlash: 0,
  };

  return {
    root: rig.root,
    updateAnimation(dt, speed, grounded, vx = 0, vz = 0, vy = 0, yaw = 0) {
      ent.animTime += dt;
      ent.grounded = grounded;
      ent.vel.x = vx;
      ent.vel.y = vy;
      ent.vel.z = vz;
      ent.yaw = yaw;
      ent.swordEquipped = false;
      ent.runBlend = THREE.MathUtils.lerp(ent.runBlend, speed > 18 ? 1 : 0, Math.min(1, 8 * dt));
      if (speed > 0.4 && grounded) {
        ent.walkPhase += dt * (4.2 + speed * 0.36);
      }
      animateEntityRig(ent, rig, dt);
      if (rig.swordPivot) rig.swordPivot.visible = false;
    },
    dispose() {
      rig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
          else obj.material?.dispose?.();
        }
      });
    },
  };
}
