"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createEnhancedRig, type EnhancedRigInstance } from "@/engine/originalRigWrapper";
import type { AvatarSkin } from "@/engine/playerRig";

export function AvatarPreview3D({ skin }: { skin: AvatarSkin }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const skinRef = useRef<AvatarSkin>(skin);
  const triggerRef = useRef<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);

  skinRef.current = skin;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const width = el.clientWidth || 300;
    const height = el.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    // Pulled back cleanly so tall hats (crown, wizard, winghelm) never clip at the top
    camera.position.set(0, 3.3, 11.2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setError("WebGL unavailable");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 2.45, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.6;
    controls.minDistance = 6.2;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xf7f5f0, 0x2b2622, 1.35));
    const keyLight = new THREE.DirectionalLight(0xf7f5f0, 1.5);
    keyLight.position.set(4, 9, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xdad2c1, 0.55);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Warm Warp-matched pedestal
    const pedestalGeo = new THREE.CylinderGeometry(1.75, 1.9, 0.12, 48);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x3f3a36,
      roughness: 0.78,
      metalness: 0.05,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.06;
    scene.add(pedestal);

    const rigHolder = new THREE.Group();
    scene.add(rigHolder);

    let rig: EnhancedRigInstance = createEnhancedRig(skinRef.current);
    rigHolder.add(rig.root);

    triggerRef.current = () => rig.triggerAction();

    // Pause autoRotate smoothly while user drags, resume gently after release
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    const onStart = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      controls.autoRotate = false;
    };
    const onEnd = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        controls.autoRotate = true;
      }, 1400);
    };
    controls.addEventListener("start", onStart);
    controls.addEventListener("end", onEnd);

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth || 300;
      const h = el.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      rig.updateAnimation(dt, 0, true);
      controls.update();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    (el as HTMLDivElement & { __refreshRig?: () => void }).__refreshRig = () => {
      rigHolder.remove(rig.root);
      rig.dispose();
      rig = createEnhancedRig(skinRef.current);
      rigHolder.add(rig.root);
      triggerRef.current = () => rig.triggerAction();
    };

    return () => {
      triggerRef.current = null;
      if (resumeTimer) clearTimeout(resumeTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("end", onEnd);
      controls.dispose();
      rig.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      delete (el as HTMLDivElement & { __refreshRig?: () => void }).__refreshRig;
    };
  }, []);

  useEffect(() => {
    const el = hostRef.current as (HTMLDivElement & { __refreshRig?: () => void }) | null;
    el?.__refreshRig?.();
  }, [
    skin.head,
    skin.torso,
    skin.leftArm,
    skin.rightArm,
    skin.leftLeg,
    skin.rightLeg,
    skin.face,
    skin.hat,
    skin.back,
  ]);

  return (
    <div className="flex flex-col gap-2.5">
      <div
        ref={hostRef}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-[4/5] w-full cursor-grab select-none overflow-hidden rounded-[4px] bg-surface-0 active:cursor-grabbing"
      >
        {error && (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-ink-mute">
            {error}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => triggerRef.current?.()}
        className="w-full rounded-[3px] border border-surface-line bg-surface-2 px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-ink-mute hover:bg-surface-0"
      >
        Play Wave
      </button>
    </div>
  );
}
