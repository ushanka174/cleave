"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export function WebglHero({ publishedCount }: { publishedCount: number }) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;

    const width = el.clientWidth || 960;
    const height = el.clientHeight || 280;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 4.2, 9.5);
    camera.lookAt(0, 0.3, 0);

    // Subtle voxel-grid field echoing Cleave's 3D world-building DNA
    const cols = 14;
    const rows = 8;
    const total = cols * rows;
    const geo = new THREE.BoxGeometry(0.55, 0.18, 0.55);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      roughness: 0.45,
      metalness: 0.35,
    });
    const inst = new THREE.InstancedMesh(geo, mat, total);
    scene.add(inst);

    // Sparse accent beacons (single brand accent color #f6821f)
    const accentGeo = new THREE.BoxGeometry(0.56, 0.24, 0.56);
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf6821f,
      emissive: 0xf6821f,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const accentCoords = [
      [3, 2],
      [7, 4],
      [10, 3],
      [5, 5],
      [11, 6],
    ];
    const accentMeshes = accentCoords.map(([cx, rz]) => {
      const m = new THREE.Mesh(accentGeo, accentMat);
      m.position.set((cx - cols / 2 + 0.5) * 0.92, 0.1, (rz - rows / 2 + 0.5) * 0.92);
      scene.add(m);
      return m;
    });

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x090b10, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(6, 10, 6);
    scene.add(key);

    const dummy = new THREE.Object3D();
    let pointerX = 0;
    let pointerY = 0;

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };
    el.addEventListener("pointermove", onMove);

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth || 960;
      const h = el.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const t = (now - start) * 0.001;

      let i = 0;
      for (let x = 0; x < cols; x++) {
        for (let z = 0; z < rows; z++) {
          const px = (x - cols / 2 + 0.5) * 0.92;
          const pz = (z - rows / 2 + 0.5) * 0.92;
          const wave = Math.sin(t * 1.15 + x * 0.45 + z * 0.35) * 0.22;
          dummy.position.set(px, wave, pz);
          dummy.updateMatrix();
          inst.setMatrixAt(i++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;

      accentMeshes.forEach((m, idx) => {
        const [cx, rz] = accentCoords[idx];
        m.position.y = 0.2 + Math.sin(t * 1.15 + cx * 0.45 + rz * 0.35) * 0.26;
      });

      camera.position.x += (pointerX * 1.2 - camera.position.x) * 0.04;
      camera.position.y += (4.2 - pointerY * 0.4 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.2, 0);

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      ro.disconnect();
      geo.dispose();
      mat.dispose();
      accentGeo.dispose();
      accentMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <section className="relative col-span-12 overflow-hidden rounded-2xl border border-surface-line bg-surface-1 shadow-card">
      <div
        ref={canvasHostRef}
        className="pointer-events-auto absolute inset-0 opacity-85"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-surface-0/95 via-surface-0/75 to-transparent" />

      <div className="relative grid grid-cols-12 items-center gap-6 px-6 py-10 sm:px-10 sm:py-14">
        <div className="col-span-12 max-w-xl space-y-4 lg:col-span-7">
          <p className="reveal reveal-1 type-meta uppercase text-accent">
            {publishedCount > 0 ? `${publishedCount} worlds live` : "Browser 3D Platform"}
          </p>
          <h1 className="reveal reveal-2 type-display text-white">
            Build 3D worlds. Play together instantly.
          </h1>
          <p className="reveal reveal-3 type-body text-zinc-400">
            Design scenes, script interactive logic, and publish straight to the web—zero downloads required.
          </p>
          <div className="reveal reveal-4 flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/studio/new"
              className="type-body rounded-lg bg-accent px-5 py-2.5 font-semibold text-zinc-950 hover:bg-accent-hover active:scale-[0.98]"
            >
              Launch Studio
            </Link>
            <a
              href="#worlds-grid"
              className="type-body rounded-lg border border-surface-line bg-surface-1/80 px-5 py-2.5 font-medium text-zinc-200 backdrop-blur-sm hover:border-zinc-500 hover:text-white active:scale-[0.98]"
            >
              Explore worlds
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
