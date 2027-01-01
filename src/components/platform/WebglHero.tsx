"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import * as THREE from "three";

interface WebglHeroProps {
  publishedCount: number;
  lastEditedLabel?: string | null;
}

export function WebglHero({ publishedCount, lastEditedLabel }: WebglHeroProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const hasWorlds = publishedCount > 0;

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;

    const width = el.clientWidth || 960;
    const height = el.clientHeight || 240;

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
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(1.5, 4.0, 8.8);
    camera.lookAt(0.5, 0.2, 0);

    // Brighter voxel-grid field so the 3D focal point reads clearly on dark surfaces
    const cols = 14;
    const rows = 8;
    const total = cols * rows;
    const geo = new THREE.BoxGeometry(0.58, 0.22, 0.58);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2c3648,
      roughness: 0.4,
      metalness: 0.3,
    });
    const inst = new THREE.InstancedMesh(geo, mat, total);
    scene.add(inst);

    // Accent beacons (#f6821f) with stronger emissive pop
    const accentGeo = new THREE.BoxGeometry(0.6, 0.34, 0.6);
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf6821f,
      emissive: 0xf6821f,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const accentCoords = [
      [8, 2],
      [10, 4],
      [12, 3],
      [9, 5],
      [11, 6],
    ];
    const accentMeshes = accentCoords.map(([cx, rz]) => {
      const m = new THREE.Mesh(accentGeo, accentMat);
      m.position.set((cx - cols / 2 + 0.5) * 0.92, 0.18, (rz - rows / 2 + 0.5) * 0.92);
      scene.add(m);
      return m;
    });

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x161b25, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.65);
    key.position.set(6, 10, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xf6821f, 0.8);
    rim.position.set(-4, 3, 5);
    scene.add(rim);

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
      const h = el.clientHeight || 240;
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
        m.position.y = 0.26 + Math.sin(t * 1.15 + cx * 0.45 + rz * 0.35) * 0.26;
      });

      camera.position.x += (1.5 + pointerX * 1.1 - camera.position.x) * 0.04;
      camera.position.y += (4.0 - pointerY * 0.35 - camera.position.y) * 0.04;
      camera.lookAt(0.5, 0.2, 0);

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

  const subtext = hasWorlds
    ? `${publishedCount} ${publishedCount === 1 ? "world" : "worlds"} live${lastEditedLabel ? ` · Last updated ${lastEditedLabel}` : " · Start from a baseplate or open Studio"}`
    : "No worlds published yet — explore templates or start from a baseplate.";

  return (
    <section className="relative col-span-12 overflow-hidden rounded-2xl border border-surface-line bg-surface-1 shadow-card">
      <div
        ref={canvasHostRef}
        className="pointer-events-auto absolute inset-0 opacity-95"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-surface-0/95 via-surface-0/65 to-transparent" />

      <div className="relative grid grid-cols-12 items-center gap-6 px-6 py-8 sm:px-9 sm:py-11">
        <div className="col-span-12 max-w-xl space-y-3.5 lg:col-span-7">
          <h1 className="reveal reveal-1 type-display text-white">
            {hasWorlds ? "Your Worlds" : "Create a World"}
          </h1>
          <p className="reveal reveal-2 type-body text-zinc-300">{subtext}</p>
          <div className="reveal reveal-3 flex flex-wrap items-center gap-3 pt-1">
            {hasWorlds ? (
              <>
                <Link
                  href="/studio/new"
                  className="type-body rounded-lg bg-accent px-5 py-2.5 font-semibold text-zinc-950 transition-all hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0 active:scale-[0.98]"
                >
                  Open Studio
                </Link>
                <a
                  href="#worlds-grid"
                  className="type-body rounded-lg border border-surface-line bg-surface-1/85 px-5 py-2.5 font-medium text-zinc-100 backdrop-blur-sm transition-all hover:border-zinc-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.98]"
                >
                  Browse Templates
                </a>
              </>
            ) : (
              <>
                <a
                  href="#worlds-grid"
                  className="type-body rounded-lg bg-accent px-5 py-2.5 font-semibold text-zinc-950 transition-all hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0 active:scale-[0.98]"
                >
                  Explore Worlds
                </a>
                <Link
                  href="/studio/new"
                  className="type-body rounded-lg border border-surface-line bg-surface-1/85 px-5 py-2.5 font-medium text-zinc-100 backdrop-blur-sm transition-all hover:border-zinc-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.98]"
                >
                  Open Studio
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
