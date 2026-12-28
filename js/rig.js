// Rigged R6 GLB & Linked Sword OBJ loaders, rig instance builder
    // ---------------- Parse Embedded R6 GLB Once ----------------
    let sharedR6Parts = null;
    let rawHeadImage = null;
    let origHeadTexture = null;

    function base64ToArrayBuffer(b64) {
      const bin = atob(b64), len = bin.length, bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    function initR6Assets() {
      const buffer = base64ToArrayBuffer(EMBEDDED_GLB_BASE64);
      const view = new DataView(buffer);
      const jsonLen = view.getUint32(12, true);
      const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
      const binOffset = 20 + jsonLen + 8;
      const binBytes = new Uint8Array(buffer, binOffset);

      function readAcc(idx) {
        const a = gltf.accessors[idx], bv = gltf.bufferViews[a.bufferView];
        const off = binOffset + (bv.byteOffset||0) + (a.byteOffset||0);
        const nComp = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT4:16 }[a.type];
        const ct = a.componentType, cs = ct===5126?4:ct===5125?4:ct===5123?2:1;
        const stride = bv.byteStride || (nComp*cs);
        const out = ct===5126 ? new Float32Array(a.count*nComp) : ct===5125 ? new Uint32Array(a.count*nComp) : new Uint16Array(a.count*nComp);
        for (let i = 0; i < a.count; i++) {
          const base = off + i*stride;
          for (let c = 0; c < nComp; c++) {
            const p = base + c*cs;
            out[i*nComp+c] = ct===5126 ? view.getFloat32(p,true) : ct===5125 ? view.getUint32(p,true) : ct===5123 ? view.getUint16(p,true) : view.getUint8(p);
          }
        }
        return { data: out, count: a.count };
      }

      const imgBv = gltf.bufferViews[gltf.images[0].bufferView];
      const imgUrl = URL.createObjectURL(new Blob([binBytes.slice(imgBv.byteOffset||0, (imgBv.byteOffset||0)+imgBv.byteLength)], { type: 'image/png' }));
      origHeadTexture = new THREE.TextureLoader().load(imgUrl, (tex) => {
        rawHeadImage = tex.image;
        URL.revokeObjectURL(imgUrl);
        applyLook(lookIdx);
      });
      origHeadTexture.flipY = false;
      origHeadTexture.encoding = THREE.sRGBEncoding;

      const jointNodes = gltf.skins[0].joints.map(j => gltf.nodes[j].name);
      sharedR6Parts = {};
      gltf.meshes.forEach(mesh => {
        const prim = mesh.primitives[0];
        const pos = readAcc(prim.attributes.POSITION);
        const nrm = readAcc(prim.attributes.NORMAL);
        const uv = readAcc(prim.attributes.TEXCOORD_0);
        const jnt = readAcc(prim.attributes.JOINTS_0);
        const idx = readAcc(prim.indices);
        const trisByJ = {};
        for (let t = 0; t < idx.count; t += 3) {
          const i0=idx.data[t], i1=idx.data[t+1], i2=idx.data[t+2];
          const jId = jnt.data[i0*4];
          if (!trisByJ[jId]) trisByJ[jId] = [];
          trisByJ[jId].push(i0,i1,i2);
        }
        Object.keys(trisByJ).forEach(jk => {
          const name = jointNodes[Number(jk)];
          const tris = trisByJ[jk], remap = new Map();
          const pA=[], nA=[], uA=[], iA=[];
          for (let k = 0; k < tris.length; k++) {
            const o = tris[k];
            let ni = remap.get(o);
            if (ni === undefined) {
              ni = pA.length/3; remap.set(o, ni);
              pA.push(pos.data[o*3], pos.data[o*3+1], pos.data[o*3+2]);
              nA.push(nrm.data[o*3], nrm.data[o*3+1], nrm.data[o*3+2]);
              uA.push(uv.data[o*2], uv.data[o*2+1]);
            }
            iA.push(ni);
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pA, 3));
          geo.setAttribute('normal', new THREE.Float32BufferAttribute(nA, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uA, 2));
          geo.setIndex(iA);
          sharedR6Parts[name] = geo;
        });
      });
    }

    // ---------------- Parse Embedded Linked Sword OBJ Once ----------------
    let sharedSwordGeo = null;
    let sharedSwordMat = null;

    function initSwordAsset() {
      const vs = [], vts = [], vns = [];
      const pA = [], uA = [], nA = [];
      for (const raw of SWORD_OBJ_TEXT.split('\n')) {
        const s = raw.trim();
        if (s.startsWith('v ')) {
          const p = s.split(/\s+/); vs.push([+p[1], +p[2], +p[3]]);
        } else if (s.startsWith('vt ')) {
          const p = s.split(/\s+/); vts.push([+p[1], +p[2]]);
        } else if (s.startsWith('vn ')) {
          const p = s.split(/\s+/); vns.push([+p[1], +p[2], +p[3]]);
        } else if (s.startsWith('f ')) {
          const toks = s.split(/\s+/).slice(1);
          for (let i = 1; i < toks.length - 1; i++) {
            [toks[0], toks[i], toks[i+1]].forEach(tok => {
              const parts = tok.split('/');
              const vi = parseInt(parts[0], 10) - 1;
              const ti = parts[1] ? parseInt(parts[1], 10) - 1 : -1;
              const ni = parts[2] ? parseInt(parts[2], 10) - 1 : -1;
              const v = vs[vi];
              pA.push(v[0], v[1], v[2]);
              if (ti >= 0 && vts[ti]) uA.push(vts[ti][0], vts[ti][1]); else uA.push(0, 0);
              if (ni >= 0 && vns[ni]) nA.push(vns[ni][0], vns[ni][1], vns[ni][2]);
            });
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pA, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uA, 2));
      if (nA.length === pA.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(nA, 3));
      else geo.computeVertexNormals();
      // Shift handle grip (Y=-2.85) to pivot origin (0,0,0) and align sharp edge along Z
      geo.translate(0, 2.85, 0);
      geo.rotateY(Math.PI / 2);
      geo.scale(0.55, 0.55, 0.55);
      sharedSwordGeo = geo;

      const swTex = new THREE.TextureLoader().load(SWORD_TEX_SRC);
      swTex.encoding = THREE.sRGBEncoding;
      swTex.anisotropy = 4;
      sharedSwordMat = new THREE.MeshStandardMaterial({
        map: swTex,
        roughness: 0.32,
        metalness: 0.65,
        side: THREE.DoubleSide
      });
    }

    function makeTintedHeadTexture(hexColor) {
      const c = document.createElement('canvas');
      c.width = rawHeadImage.width; c.height = rawHeadImage.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(rawHeadImage, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
      const tr=(hexColor>>16)&255, tg=(hexColor>>8)&255, tb=hexColor&255;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i]+d[i+1]+d[i+2])/3;
        // Exact 1.0 match for skin background pixels (no unintended darkening); preserve dark face lines
        const a = lum >= 90 ? 1 : Math.max(0, (lum - 16) / 74);
        d[i]=Math.round(tr*a); d[i+1]=Math.round(tg*a); d[i+2]=Math.round(tb*a);
      }
      ctx.putImageData(id, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.flipY = false; tex.encoding = THREE.LinearEncoding; tex.anisotropy = 4;
      return tex;
    }

    function createR6RigInstance(look) {
      const mats = {
        head: new THREE.MeshStandardMaterial({ map: origHeadTexture, color: 0xffffff, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        torso: new THREE.MeshStandardMaterial({ color: look.torso, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        leftArm: new THREE.MeshStandardMaterial({ color: look.leftArm, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        rightArm: new THREE.MeshStandardMaterial({ color: look.rightArm, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        leftLeg: new THREE.MeshStandardMaterial({ color: look.leftLeg, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide }),
        rightLeg: new THREE.MeshStandardMaterial({ color: look.rightLeg, roughness: 0.45, metalness: 0.07, side: THREE.DoubleSide })
      };
      function makePart(name, pivot, mat) {
        const g = new THREE.Group();
        g.position.set(pivot[0], pivot[1], pivot[2]);
        const geo = sharedR6Parts[name].clone();
        geo.translate(-pivot[0], -pivot[1], -pivot[2]);
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true; m.receiveShadow = true;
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
      leftArm.position.set(1.5, 0.5, 0);
      rightArm.position.set(-1.5, 0.5, 0);
      torso.add(head, leftArm, rightArm);
      bodyPivot.add(torso, leftLeg, rightLeg);

      // Mount The Original Linked Sword centered in the R6 right fist (exact Roblox RightGrip)
      const swordPivot = new THREE.Group();
      swordPivot.position.set(0, -1.32, 0.08);
      swordPivot.rotation.order = 'XYZ';
      swordPivot.rotation.set(Math.PI / 2, 0, 0);
      const swordMesh = new THREE.Mesh(sharedSwordGeo, sharedSwordMat);
      swordMesh.castShadow = true;
      swordPivot.add(swordMesh);
      rightArm.add(swordPivot);

      const applyHeadTint = (headHex) => {
        if (headHex === null) { mats.head.map = origHeadTexture; mats.head.color.setHex(0xffffff); }
        else if (rawHeadImage) { mats.head.map = makeTintedHeadTexture(headHex); mats.head.color.setHex(0xffffff); }
        else { mats.head.color.setHex(headHex); }
        mats.head.needsUpdate = true;
      };
      if (rawHeadImage && look.head !== null) applyHeadTint(look.head);

      return { root, bodyPivot, torso, head, leftArm, rightArm, leftLeg, rightLeg, swordPivot, mats, applyHeadTint };
    }


    // ---------------- Shared Procedural R6 + Sword Animation ----------------
    function animateEntityRig(ent, rig, dt) {
      ent.animTime += dt;
      const t = ent.animTime;
      const hSpeed = Math.hypot(ent.vel.x, ent.vel.z);

      let tY = 1.0, tRX = 0, tRY = 0, tRZ = 0;
      let hRX = 0, hRY = 0, hRZ = 0;
      let lAX = 0, lAZ = 0, rAX = -0.35, rAZ = -0.06;
      let lLX = 0, rLX = 0, flipX = 0;
      let swRX = Math.PI / 2;

      if (ent.emote === 'flip') {
        ent.emoteTimer += dt;
        const p = Math.min(1, ent.emoteTimer / 0.72);
        flipX = -p * Math.PI * 2;
        lAX = -2.1; rAX = -2.1; lLX = 0.6; rLX = 0.6;
        if (p >= 1) { ent.emote = null; if (ent === player) updateEmoteButtons(); }
      } else if (ent.emote === 'wave') {
        rAX = -2.85; rAZ = -0.32 + Math.sin(t * 10) * 0.34; lAZ = 0.1; hRZ = 0.08;
      } else if (ent.emote === 'dance') {
        const beat = t * 9.5;
        tY = 1.0 + Math.abs(Math.sin(beat)) * 0.25;
        tRY = Math.sin(beat*0.5)*0.28; hRY = -tRY;
        lAX = -1.5 + Math.sin(beat)*0.85; rAX = -1.5 - Math.sin(beat)*0.85;
        lLX = Math.sin(beat)*0.35; rLX = -lLX;
      } else {
        const equipped = (ent.swordEquipped !== false);
        if (ent.climbing) {
          // Classic Roblox R6 ladder climbing animation (hand-over-hand)
          const climbSpd = Math.abs(ent.vel.y);
          if (climbSpd > 0.5) ent.climbPhase += dt * 10.5;
          const cp = ent.climbPhase;
          lAX = -2.45 + Math.sin(cp) * 0.52;
          rAX = -2.45 - Math.sin(cp) * 0.52;
          lAZ = 0.12; rAZ = -0.12;
          lLX = -Math.sin(cp) * 0.52;
          rLX = Math.sin(cp) * 0.52;
          tRX = 0.12;
        } else if (!ent.grounded) {
          // Authentic classic Roblox R6 Jump/Fall pose: arms straight overhead (PI), legs straight down (0), upright torso
          lAX = -Math.PI;
          rAX = equipped ? -Math.PI / 2 : -Math.PI;
          lAZ = 0.06;
          rAZ = equipped ? -0.03 : -0.06;
          lLX = 0;
          rLX = 0;
          tRX = 0;
        } else if (hSpeed > 0.7) {
          const sn = Math.min(1.6, hSpeed / 14.5);
          ent.walkPhase += dt * (8.5 * sn + 1.5);
          const w = ent.walkPhase, amp = 0.74 * Math.min(1.35, sn);
          lLX = -Math.sin(w)*amp; rLX = Math.sin(w)*amp;
          lAX = Math.sin(w - 0.22)*amp*1.05;
          if (equipped) {
            // Classic Roblox tool-equipped hold: right arm stays straight forward holding sword upright
            rAX = -Math.PI / 2 + Math.sin(w - 0.22) * 0.07 * sn;
            lAZ = 0.08; rAZ = -0.03;
          } else {
            // Classic Roblox unarmed R6 walk swing
            rAX = -Math.sin(w - 0.22)*amp*1.05;
            lAZ = 0.06; rAZ = -0.06;
          }
          tY = 1.0 + Math.abs(Math.cos(w))*0.14*Math.min(1.2, sn) - ent.landDip;
          tRX = 0.1*Math.min(1.5, sn); tRY = Math.sin(w)*0.08; tRZ = ent.turnBank || 0;
          hRY = -Math.sin(w - 0.35)*0.08;
        } else {
          tY = 1.0 + Math.sin(t*2.4)*0.04 - ent.landDip;
          if (equipped) {
            rAX = -Math.PI / 2 + Math.sin(t*2.4)*0.03;
            lAZ = 0.08; rAZ = -0.03;
          } else {
            rAX = Math.sin(t*2.4)*0.03;
            lAX = -Math.sin(t*2.4)*0.03;
            lAZ = 0.06; rAZ = -0.06;
          }
          hRY = Math.sin(t*0.9)*0.12;
        }

        // Best-practice 5-phase Sword Combat Animation:
        // Ready Stance -> Anticipation Coil -> Fast Active Swing (peak ~65%) -> Follow-Through Overshoot -> Recovery
        // Torso rotates FIRST to drive the arm; alternating forehand / backhand combo slashes.
        const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
        const easeInOutQuart = x => x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
        if (ent.attackType === 'slash') {
          ent.attackTimer += dt;
          const p = Math.min(1, ent.attackTimer / 0.32);
          const backhand = ((ent.comboStep || 0) % 2 === 1);
          const dir = backhand ? -1 : 1;

          // Fire slash smear STRICTLY at start of active swing phase (never during anticipation!)
          if (p >= 0.22 && !ent.swingVfxFired) {
            ent.swingVfxFired = true;
            spawnSlashArc(ent.pos, ent.yaw, false, ent.comboStep || 0);
          }
          // Fire tip sparks at peak swing velocity (~65% through active arc)
          if (p >= 0.39 && !ent.sparkVfxFired) {
            ent.sparkVfxFired = true;
            spawnTipSparks(ent.pos, ent.yaw, false, ent.comboStep || 0);
          }

          if (p < 0.22) {
            // Phase 2: Anticipation / wind-up coil (clear readable silhouette tell)
            const w = easeOutCubic(p / 0.22);
            tRY = THREE.MathUtils.lerp(0, -0.38 * dir, w);
            tRX = THREE.MathUtils.lerp(0, -0.06, w);
            rAX = THREE.MathUtils.lerp(-Math.PI / 2, backhand ? -1.18 : -2.35, w);
            rAZ = THREE.MathUtils.lerp(-0.03, -0.46 * dir, w);
            lAX = THREE.MathUtils.lerp(lAX, -0.45 * dir, w * 0.7);
            swRX = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.42, w);
          } else if (p < 0.52) {
            // Phase 3: Active swing (fast whip peaking ~65% through arc, torso leads arm, wrist snaps)
            const a = (p - 0.22) / 0.30;
            const s = easeInOutQuart(a);
            const torsoLead = easeOutCubic(Math.min(1, a * 1.25));
            tRY = THREE.MathUtils.lerp(-0.38 * dir, 0.44 * dir, torsoLead);
            tRX = THREE.MathUtils.lerp(-0.06, 0.16, torsoLead);
            rAX = THREE.MathUtils.lerp(backhand ? -1.18 : -2.35, backhand ? -2.05 : -0.68, s);
            rAZ = THREE.MathUtils.lerp(-0.46 * dir, 0.52 * dir, s);
            lAX = THREE.MathUtils.lerp(-0.45 * dir, 0.42 * dir, s);
            // Wrist snap accelerates blade tip through peak
            swRX = THREE.MathUtils.lerp(Math.PI * 0.42, Math.PI * 0.88, easeOutCubic(a));
          } else if (p < 0.74) {
            // Phase 4: Follow-through overshoot (~35-45 deg past center to sell blade weight)
            const f = easeOutCubic((p - 0.52) / 0.22);
            tRY = THREE.MathUtils.lerp(0.44 * dir, 0.52 * dir, f);
            tRX = THREE.MathUtils.lerp(0.16, 0.12, f);
            rAX = THREE.MathUtils.lerp(backhand ? -2.05 : -0.68, backhand ? -2.18 : -0.56, f);
            rAZ = THREE.MathUtils.lerp(0.52 * dir, 0.62 * dir, f);
            lAX = THREE.MathUtils.lerp(0.42 * dir, 0.48 * dir, f);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.88, Math.PI * 0.92, f);
          } else {
            // Phase 5: Smooth recovery back to Ready Stance
            const r = easeOutCubic((p - 0.74) / 0.26);
            tRY = THREE.MathUtils.lerp(0.52 * dir, 0, r);
            tRX = THREE.MathUtils.lerp(0.12, 0, r);
            rAX = THREE.MathUtils.lerp(backhand ? -2.18 : -0.56, -Math.PI / 2, r);
            rAZ = THREE.MathUtils.lerp(0.62 * dir, -0.03, r);
            lAX = THREE.MathUtils.lerp(0.48 * dir, lAX, r);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.92, Math.PI / 2, r);
          }
          if (p >= 1) ent.attackType = null;
        } else if (ent.attackType === 'lunge') {
          ent.attackTimer += dt;
          const p = Math.min(1, ent.attackTimer / 0.38);

          if (p >= 0.20 && !ent.swingVfxFired) {
            ent.swingVfxFired = true;
            spawnSlashArc(ent.pos, ent.yaw, true, 0);
          }
          if (p >= 0.30 && !ent.sparkVfxFired) {
            ent.sparkVfxFired = true;
            spawnTipSparks(ent.pos, ent.yaw, true, 0);
          }

          if (p < 0.20) {
            // Phase 2: Quick pullback anticipation coil
            const w = easeOutCubic(p / 0.20);
            tRY = THREE.MathUtils.lerp(0, -0.26, w);
            tRX = THREE.MathUtils.lerp(0, -0.07, w);
            rAX = THREE.MathUtils.lerp(-Math.PI / 2, -1.15, w);
            rAZ = THREE.MathUtils.lerp(-0.03, -0.24, w);
            lAX = THREE.MathUtils.lerp(lAX, -0.55, w);
            swRX = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.85, w);
          } else if (p < 0.50) {
            // Phase 3: Explosive forward thrust (torso leans in, blade flat along +Z)
            const a = easeOutCubic((p - 0.20) / 0.30);
            tRY = THREE.MathUtils.lerp(-0.26, 0.18, a);
            tRX = THREE.MathUtils.lerp(-0.07, 0.24, a);
            rAX = THREE.MathUtils.lerp(-1.15, -Math.PI / 2, a);
            rAZ = THREE.MathUtils.lerp(-0.24, -0.02, a);
            lAX = THREE.MathUtils.lerp(-0.55, 0.68, a);
            swRX = THREE.MathUtils.lerp(Math.PI * 0.85, Math.PI, a);
          } else if (p < 0.76) {
            // Phase 4: Dynamic follow-through settle (no frozen dead hold)
            const f = (p - 0.50) / 0.26;
            tRY = THREE.MathUtils.lerp(0.18, 0.12, f);
            tRX = THREE.MathUtils.lerp(0.24, 0.18, f);
            rAX = -Math.PI / 2 + Math.sin(f * Math.PI) * 0.04;
            rAZ = -0.02;
            lAX = THREE.MathUtils.lerp(0.68, 0.52, f);
            swRX = Math.PI;
          } else {
            // Phase 5: Recovery to Ready Stance
            const r = easeOutCubic((p - 0.76) / 0.24);
            tRY = THREE.MathUtils.lerp(0.12, 0, r);
            tRX = THREE.MathUtils.lerp(0.18, 0, r);
            rAX = -Math.PI / 2;
            rAZ = -0.03;
            lAX = THREE.MathUtils.lerp(0.52, lAX, r);
            swRX = THREE.MathUtils.lerp(Math.PI, Math.PI / 2, r);
          }
          if (p >= 1) ent.attackType = null;
        }
      }

      const tgtSq = 1;
      ent.squash += (tgtSq - ent.squash) * Math.min(1, 12*dt);
      ent.landDip += (0 - ent.landDip) * Math.min(1, 10*dt);

      const la = Math.min(1, (ent.attackType ? 34 : 18) * dt);
      rig.bodyPivot.rotation.x = ent.emote === 'flip' ? flipX : THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0, la);
      rig.torso.position.y = THREE.MathUtils.lerp(rig.torso.position.y, tY, la);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, tRX, la);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, tRY, la);
      rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, tRZ, la);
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

      // Hit flash emissive pulse
      if (ent.hitFlash > 0) {
        ent.hitFlash -= dt;
        const em = ent.hitFlash > 0 ? 0xffffff : 0x000000;
        const ei = ent.hitFlash > 0 ? 0.55 : 0;
        Object.values(rig.mats).forEach(m => { m.emissive.setHex(em); m.emissiveIntensity = ei; });
      }

      rig.root.position.copy(ent.pos);
      rig.root.rotation.y = ent.yaw;
      const sx = 1 / Math.sqrt(ent.squash);
      rig.root.scale.set(sx, ent.squash, sx);
    }

