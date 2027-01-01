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

    const width = el.clientWidth || 480;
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
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 4.4, 8.6);
    camera.lookAt(0, 0.1, 0);

    const cols = 10;
    const rows = 6;
    const total = cols * rows;
    const geo = new THREE.BoxGeometry(0.62, 0.18, 0.62);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3f3a36,
      roughness: 0.72,
      metalness: 0.08,
    });
    const inst = new THREE.InstancedMesh(geo, mat, total);
    scene.add(inst);

    const accentGeo = new THREE.BoxGeometry(0.64, 0.28, 0.64);
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf7f5f0,
      emissive: 0xdad2c1,
      emissiveIntensity: 0.2,
      roughness: 0.45,
    });
    const accentCoords = [
      [2, 2],
      [5, 3],
      [7, 1],
      [4, 4],
    ];
    const accentMeshes = accentCoords.map(([cx, rz]) => {
      const m = new THREE.Mesh(accentGeo, accentMat);
      m.position.set((cx - cols / 2 + 0.5) * 0.94, 0.12, (rz - rows / 2 + 0.5) * 0.94);
      scene.add(m);
      return m;
    });

    scene.add(new THREE.HemisphereLight(0xf7f5f0, 0x2b2622, 1.15));
    const key = new THREE.DirectionalLight(0xf7f5f0, 1.1);
    key.position.set(5, 9, 5);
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
      const w = el.clientWidth || 480;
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
          const px = (x - cols / 2 + 0.5) * 0.94;
          const pz = (z - rows / 2 + 0.5) * 0.94;
          const wave = Math.sin(t * 0.8 + x * 0.45 + z * 0.35) * 0.14;
          dummy.position.set(px, wave, pz);
          dummy.updateMatrix();
          inst.setMatrixAt(i++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;

      accentMeshes.forEach((m, idx) => {
        const [cx, rz] = accentCoords[idx];
        m.position.y = 0.2 + Math.sin(t * 0.8 + cx * 0.45 + rz * 0.35) * 0.16;
      });

      camera.position.x += (pointerX * 0.9 - camera.position.x) * 0.04;
      camera.position.y += (4.4 - pointerY * 0.3 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.1, 0);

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
    ? `${publishedCount} ${publishedCount === 1 ? "world" : "worlds"} published${lastEditedLabel ? ` · last updated ${lastEditedLabel}` : ""}. Open Studio to keep building or jump into a world.`
    : "No worlds published yet. Start from a baseplate in Studio or inspect the workspace.";

  return (
    <section className="col-span-12 border-b border-surface-line pb-10 pt-4">
      <div className="grid grid-cols-12 items-center gap-8">
        {/* Left editorial column: weight-400 Inter + Instrument Serif italic accent */}
        <div className="col-span-12 space-y-5 lg:col-span-7">
          <p className="reveal reveal-1 type-meta text-ink-mute">
            {hasWorlds ? "WORKSPACE / WORLDS" : "WORKSPACE / NEW"}
          </p>
          <h1 className="reveal reveal-2 type-display text-ink">
            {hasWorlds ? (
              <>
                Your{" "}
                <span className="font-serif italic tracking-normal">worlds</span>, ready to edit.
              </>
            ) : (
              <>
                Create a{" "}
                <span className="font-serif italic tracking-normal">world</span>.
              </>
            )}
          </h1>
          <p className="reveal reveal-3 type-body max-w-xl text-ink-body">{subtext}</p>
          <div className="reveal reveal-4 flex flex-wrap items-center gap-3 pt-1">
            {hasWorlds ? (
              <>
                <Link
                  href="/studio/new"
                  className="rounded-[3px] bg-ink px-4 py-2 text-sm font-medium text-[#2b2622] hover:bg-ink-strong"
                >
                  Open Studio
                </Link>
                <a
                  href="#worlds-grid"
                  className="rounded-[3px] border border-surface-line bg-surface-0 px-4 py-2 text-sm font-medium text-ink hover:bg-surface-1"
                >
                  Browse worlds
                </a>
              </>
            ) : (
              <>
                <a
                  href="#worlds-grid"
                  className="rounded-[3px] bg-ink px-4 py-2 text-sm font-medium text-[#2b2622] hover:bg-ink-strong"
                >
                  Explore worlds
                </a>
                <Link
                  href="/studio/new"
                  className="rounded-[3px] border border-surface-line bg-surface-0 px-4 py-2 text-sm font-medium text-ink hover:bg-surface-1"
                >
                  Open Studio
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Right Warp-style framed viewport tile (3:2 ratio, flat hairline, DM Mono chrome) */}
        <div className="col-span-12 overflow-hidden rounded-[4px] border border-surface-line bg-surface-1 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-surface-line px-3 py-2">
            <span className="type-meta text-ink-mute">viewport.3d</span>
            <span className="type-meta text-ink-mute">webgl</span>
          </div>
          <div ref={canvasHostRef} className="aspect-[3/2] w-full" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
