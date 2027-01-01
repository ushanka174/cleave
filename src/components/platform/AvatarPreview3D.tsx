"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createEnhancedRig, type EnhancedRigInstance } from "@/engine/originalRigWrapper";
import type { AvatarSkin } from "@/engine/playerRig";
import { resolveAccessoryAction } from "@/engine/accessoryAnims";

export function AvatarPreview3D({ skin }: { skin: AvatarSkin }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const skinRef = useRef<AvatarSkin>(skin);
  const triggerRef = useRef<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);

  skinRef.current = skin;
  const currentAction = resolveAccessoryAction(skin.hat, skin.back);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const width = el.clientWidth || 260;
    const height = el.clientHeight || 340;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 3.0, 8.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setError("WebGL unavailable");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 2.5, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 4.5;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.35));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(4, 9, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    const pedestalGeo = new THREE.CylinderGeometry(1.75, 1.9, 0.14, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1f2430,
      roughness: 0.7,
      metalness: 0.15,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.07;
    scene.add(pedestal);

    const rigHolder = new THREE.Group();
    scene.add(rigHolder);

    let rig: EnhancedRigInstance = createEnhancedRig(skinRef.current);
    rigHolder.add(rig.root);

    triggerRef.current = () => rig.triggerAction();

    let isDragging = false;
    const onStart = () => { isDragging = true; };
    const onEnd = () => { isDragging = false; };
    controls.addEventListener("start", onStart);
    controls.addEventListener("end", onEnd);

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth || 260;
      const h = el.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!isDragging) rigHolder.rotation.y += dt * 0.45;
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
  }, [skin.head, skin.torso, skin.leftArm, skin.rightArm, skin.leftLeg, skin.rightLeg, skin.face, skin.hat, skin.back]);

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-surface-line bg-surface-1 p-3">
      <div
        ref={hostRef}
        onContextMenu={(e) => e.preventDefault()}
        className="relative select-none aspect-[3/4] w-full max-w-[280px] cursor-grab overflow-hidden rounded-md bg-gradient-to-b from-surface-2/80 to-surface-0 active:cursor-grabbing"
      >
        {error && (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-zinc-400">
            {error}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => triggerRef.current?.()}
        className="w-full rounded-md border border-surface-line bg-surface-2 px-3 py-2 text-xs font-semibold text-zinc-100 transition-colors hover:border-zinc-500 hover:bg-surface-0"
      >
        Play: {currentAction.label}
      </button>
      <p className="text-[11px] text-zinc-400">Drag to orbit · Scroll to zoom</p>
    </div>
  );
}
