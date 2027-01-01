"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { useStudioStore } from "@/store/useStudioStore";
import { applyClearBlueSky } from "@/engine/skybox";
import { getBaseStudTexture, makeSpawnTexture } from "@/engine/originalTextures";
import { createGameRuntime } from "@/engine/runtime";
import { MobileControls } from "@/components/play/MobileControls";
import type { AvatarSkin } from "@/engine/playerRig";
import type { SceneData, SceneObject, Vec3 } from "@/types/scene";

const TEST_SKIN: AvatarSkin = {
  head: "#fcd5b5",
  torso: "#dc2626",
  leftArm: "#fcd5b5",
  rightArm: "#fcd5b5",
  leftLeg: "#1e293b",
  rightLeg: "#1e293b",
  face: "smile",
  hat: "none",
  back: "none",
};

function PlayTestViewport({ sceneData }: { sceneData: SceneData }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<ReturnType<typeof createGameRuntime> | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const rt = createGameRuntime(el, { sceneData, skin: TEST_SKIN });
    runtimeRef.current = rt;
    return () => {
      rt.dispose();
      runtimeRef.current = null;
    };
  }, [sceneData]);

  return (
    <div className="relative h-full w-full flex-1 bg-[#6cb8ff]">
      <div ref={hostRef} onContextMenu={(e) => e.preventDefault()} className="h-full w-full touch-none" />
      <MobileControls
        onMove={(f, r) => runtimeRef.current?.setTouchMove(f, r)}
        onJump={(p) => runtimeRef.current?.setTouchJump(p)}
        onSprint={(a) => runtimeRef.current?.setTouchSprint(a)}
      />
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-surface-0/85 px-3 py-1 font-mono text-[10px] text-emerald-300 backdrop-blur-sm">
        PLAY TEST — Press Stop to return to editor
      </div>
    </div>
  );
}

interface BuiltEntry {
  object3d: THREE.Object3D;
  light?: THREE.PointLight;
  disposables: Array<{ dispose: () => void }>;
  signature: string;
}

function getObjSignature(obj: SceneObject): string {
  return JSON.stringify({
    type: obj.type,
    scale: obj.scale,
    color: obj.props?.color,
    isBaseplate: obj.props?.isBaseplate,
    texture: obj.props?.texture,
    intensity: obj.props?.intensity,
    distance: obj.props?.distance,
  });
}

function buildSceneEntry(obj: SceneObject): BuiltEntry {
  const disposables: Array<{ dispose: () => void }> = [];
  const colorHex =
    typeof obj.props?.color === "string"
      ? obj.props.color
      : obj.type === "spawn"
        ? "#d4d4d8"
        : obj.type === "light"
          ? "#fff7ed"
          : obj.type === "script"
            ? "#10b981"
            : "#a1a1aa";

  let mesh: THREE.Mesh;
  let light: THREE.PointLight | undefined;

  if (obj.type === "spawn") {
    const geo = new THREE.BoxGeometry(obj.scale[0], obj.scale[1], obj.scale[2]);
    const spawnTex = makeSpawnTexture();
    const topMat = new THREE.MeshStandardMaterial({ map: spawnTex, roughness: 0.72, metalness: 0.05 });
    const sideMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78, metalness: 0.04 });
    disposables.push(geo, spawnTex, topMat, sideMat);
    mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  } else if (obj.type === "light") {
    const geo = new THREE.OctahedronGeometry(0.85, 0);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    disposables.push(geo, mat);
    mesh = new THREE.Mesh(geo, mat);
    const intensity = typeof obj.props?.intensity === "number" ? obj.props.intensity : 2;
    const distance = typeof obj.props?.distance === "number" ? obj.props.distance : 40;
    light = new THREE.PointLight(colorHex, intensity * 12, distance, 1.5);
    mesh.add(light);
  } else if (obj.type === "script") {
    const geo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    const mat = new THREE.MeshStandardMaterial({
      color: "#10b981",
      emissive: "#065f46",
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });
    disposables.push(geo, mat);
    mesh = new THREE.Mesh(geo, mat);
  } else {
    const isBaseplate = obj.props?.isBaseplate === true || obj.props?.texture === "grid";
    const geo = new THREE.BoxGeometry(obj.scale[0], obj.scale[1], obj.scale[2]);
    const studTex = getBaseStudTexture(colorHex).clone();
    studTex.needsUpdate = true;
    studTex.wrapS = THREE.RepeatWrapping;
    studTex.wrapT = THREE.RepeatWrapping;
    studTex.repeat.set(Math.max(1, obj.scale[0] / 4), Math.max(1, obj.scale[2] / 4));
    const mat = new THREE.MeshStandardMaterial({
      map: studTex,
      roughness: isBaseplate ? 0.88 : 0.72,
      metalness: 0.04,
    });
    disposables.push(geo, studTex, mat);
    mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isBaseplate;
    mesh.receiveShadow = true;
  }

  mesh.position.set(obj.position[0], obj.position[1], obj.position[2]);
  mesh.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
  mesh.userData.sceneObjectId = obj.id;

  return {
    object3d: mesh,
    light,
    disposables,
    signature: getObjSignature(obj),
  };
}

function EditorViewport() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const {
    scene: sceneData,
    selectedId,
    transformMode,
    snapSize,
    showGrid,
    focusRequest,
    selectObject,
    updateObject,
    pushSnapshot,
  } = useStudioStore();

  const entriesRef = useRef<Map<string, BuiltEntry>>(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const gizmoRef = useRef<TransformControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const boxHelperRef = useRef<THREE.BoxHelper | null>(null);
  const draggingRef = useRef(false);
  const dragStartSnapshotRef = useRef<SceneData | null>(null);
  const [webGLError, setWebGLError] = useState<string | null>(null);

  // Initialize Three.js editor once
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
    } catch (err) {
      setWebGLError(err instanceof Error ? err.message : "Could not initialize 3D viewport.");
      return;
    }

    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6cb8ff);
    sceneRef.current = scene;

    let disposeSky: (() => void) | null = null;
    try {
      disposeSky = applyClearBlueSky(scene).dispose;
    } catch {
      scene.add(new THREE.HemisphereLight(0xdbeafe, 0x6b7280, 1.0));
      const sun = new THREE.DirectionalLight(0xffffff, 1.2);
      sun.position.set(45, 72, 52);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      scene.add(sun);
    }

    const grid = new THREE.GridHelper(256, 64, 0x3f3f46, 0x27272a);
    grid.position.y = 0.02;
    scene.add(grid);
    gridRef.current = grid;

    const camera = new THREE.PerspectiveCamera(55, w / h, 0.2, 1200);
    camera.position.set(24, 20, 28);
    cameraRef.current = camera;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.maxDistance = 400;
    orbit.target.set(0, 1, 0);
    orbit.update();
    orbitRef.current = orbit;

    const gizmo = new TransformControls(camera, renderer.domElement);
    gizmo.setSize(0.85);
    const gizmoHelper = gizmo.getHelper();
    scene.add(gizmoHelper);
    gizmoRef.current = gizmo;

    const onDraggingChanged = (event: { value: unknown }) => {
      const isDrag = Boolean(event.value);
      orbit.enabled = !isDrag;
      if (isDrag) {
        draggingRef.current = true;
        dragStartSnapshotRef.current = structuredClone(useStudioStore.getState().scene);
      } else {
        if (dragStartSnapshotRef.current) {
          pushSnapshot(dragStartSnapshotRef.current);
          dragStartSnapshotRef.current = null;
        }
        draggingRef.current = false;
      }
    };
    gizmo.addEventListener("dragging-changed", onDraggingChanged);

    const onObjectChange = () => {
      if (!draggingRef.current) return;
      const obj3d = gizmo.object;
      if (!obj3d) return;
      const id = obj3d.userData.sceneObjectId as string | undefined;
      if (!id) return;
      const state = useStudioStore.getState();
      const target = state.scene.objects.find((o) => o.id === id);
      if (!target) return;

      if (gizmo.mode === "translate") {
        const nextPos: Vec3 = [
          Number(obj3d.position.x.toFixed(2)),
          Number(obj3d.position.y.toFixed(2)),
          Number(obj3d.position.z.toFixed(2)),
        ];
        updateObject(id, { position: nextPos }, true);
      } else if (gizmo.mode === "rotate") {
        const nextRot: Vec3 = [
          Number(obj3d.rotation.x.toFixed(4)),
          Number(obj3d.rotation.y.toFixed(4)),
          Number(obj3d.rotation.z.toFixed(4)),
        ];
        updateObject(id, { rotation: nextRot }, true);
      } else if (gizmo.mode === "scale") {
        const nextScale: Vec3 = [
          Number(Math.max(0.25, target.scale[0] * obj3d.scale.x).toFixed(2)),
          Number(Math.max(0.25, target.scale[1] * obj3d.scale.y).toFixed(2)),
          Number(Math.max(0.25, target.scale[2] * obj3d.scale.z).toFixed(2)),
        ];
        // Reset mesh scale back to 1 after baking into BoxGeometry scale on release
        if (target.type === "part" || target.type === "spawn") {
          obj3d.scale.set(1, 1, 1);
          updateObject(id, { scale: nextScale }, true);
        }
      }
    };
    gizmo.addEventListener("objectChange", onObjectChange);

    // Raycast click-to-select (distinguish click from orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (draggingRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const pickables = Array.from(entriesRef.current.values()).map((entry) => entry.object3d);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.sceneObjectId as string | undefined;
        if (id) selectObject(id);
      } else {
        selectObject(null);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const rw = Math.max(1, el.clientWidth);
      const rh = Math.max(1, el.clientHeight);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    });
    resizeObserver.observe(el);

    let rafId = 0;
    let stopped = false;
    const renderLoop = () => {
      if (stopped) return;
      rafId = requestAnimationFrame(renderLoop);
      orbit.update();
      if (boxHelperRef.current) {
        boxHelperRef.current.update();
      }
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(renderLoop);

    const currentEntries = entriesRef.current;
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      gizmo.removeEventListener("dragging-changed", onDraggingChanged);
      gizmo.removeEventListener("objectChange", onObjectChange);
      gizmo.detach();
      gizmo.dispose();
      orbit.dispose();
      if (boxHelperRef.current) {
        scene.remove(boxHelperRef.current);
        boxHelperRef.current.dispose();
        boxHelperRef.current = null;
      }
      currentEntries.forEach((entry) => {
        scene.remove(entry.object3d);
        entry.disposables.forEach((d) => d.dispose());
      });
      currentEntries.clear();
      disposeSky?.();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
      orbitRef.current = null;
      gizmoRef.current = null;
      cameraRef.current = null;
    };
  }, [selectObject, updateObject, pushSnapshot]);

  // Sync SceneData objects into Three.js scene
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const entries = entriesRef.current;
    const validIds = new Set(sceneData.objects.map((o) => o.id));

    // Remove deleted objects
    Array.from(entries.entries()).forEach(([id, entry]) => {
      if (!validIds.has(id)) {
        if (gizmoRef.current?.object === entry.object3d) {
          gizmoRef.current.detach();
        }
        scene.remove(entry.object3d);
        entry.disposables.forEach((d) => d.dispose());
        entries.delete(id);
      }
    });

    // Add or update existing objects
    for (const obj of sceneData.objects) {
      const existing = entries.get(obj.id);
      const sig = getObjSignature(obj);
      if (!existing) {
        const built = buildSceneEntry(obj);
        scene.add(built.object3d);
        entries.set(obj.id, built);
      } else if (existing.signature !== sig) {
        const wasAttached = gizmoRef.current?.object === existing.object3d;
        if (wasAttached) gizmoRef.current?.detach();
        scene.remove(existing.object3d);
        existing.disposables.forEach((d) => d.dispose());
        const rebuilt = buildSceneEntry(obj);
        scene.add(rebuilt.object3d);
        entries.set(obj.id, rebuilt);
        if (wasAttached && transformMode !== "select") {
          gizmoRef.current?.attach(rebuilt.object3d);
        }
      } else if (!draggingRef.current) {
        existing.object3d.position.set(obj.position[0], obj.position[1], obj.position[2]);
        existing.object3d.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
      }
    }
  }, [sceneData, transformMode]);

  // Attach/detach TransformControls and selection BoxHelper
  useEffect(() => {
    const scene = sceneRef.current;
    const gizmo = gizmoRef.current;
    if (!scene || !gizmo) return;

    if (boxHelperRef.current) {
      scene.remove(boxHelperRef.current);
      boxHelperRef.current.dispose();
      boxHelperRef.current = null;
    }

    const entry = selectedId ? entriesRef.current.get(selectedId) : undefined;
    if (!entry) {
      gizmo.detach();
      return;
    }

    const helper = new THREE.BoxHelper(entry.object3d, 0x38bdf8);
    scene.add(helper);
    boxHelperRef.current = helper;

    if (transformMode === "select") {
      gizmo.detach();
    } else {
      gizmo.setMode(transformMode);
      gizmo.attach(entry.object3d);
    }
  }, [selectedId, transformMode, sceneData]);

  // Apply grid snap & helper grid visibility
  useEffect(() => {
    const gizmo = gizmoRef.current;
    if (gizmo) {
      gizmo.setTranslationSnap(snapSize > 0 ? snapSize : null);
      gizmo.setRotationSnap(snapSize > 0 ? THREE.MathUtils.degToRad(15) : null);
      gizmo.setScaleSnap(snapSize > 0 ? 0.25 : null);
    }
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [snapSize, showGrid]);

  // Focus camera on selected object when requested (F key or Focus button)
  useEffect(() => {
    if (focusRequest === 0 || !selectedId) return;
    const entry = entriesRef.current.get(selectedId);
    const orbit = orbitRef.current;
    const camera = cameraRef.current;
    if (!entry || !orbit || !camera) return;

    const target = entry.object3d.position.clone();
    const box = new THREE.Box3().setFromObject(entry.object3d);
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(10, Math.min(80, size.length() * 1.8));
    const dir = camera.position.clone().sub(orbit.target).normalize();
    if (dir.lengthSq() < 0.01) dir.set(1, 0.7, 1).normalize();
    orbit.target.copy(target);
    camera.position.copy(target).addScaledVector(dir, dist);
    orbit.update();
  }, [focusRequest, selectedId]);

  const selectedObj = sceneData.objects.find((o) => o.id === selectedId);

  return (
    <main className="relative flex flex-1 overflow-hidden bg-[#6cb8ff]">
      <div ref={hostRef} className="h-full w-full touch-none" />
      {webGLError && (
        <div className="absolute inset-x-4 top-4 mx-auto max-w-md rounded border border-red-500/40 bg-surface-1 p-3 text-xs text-red-200">
          {webGLError}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-surface-0/80 px-3 py-1 font-mono text-[10px] text-zinc-300 backdrop-blur-sm">
        {selectedObj
          ? `${selectedObj.name} · Drag gizmo · F Focus`
          : `${sceneData.objects.length} objects · Drag to orbit · Pinch/scroll to zoom`}
      </div>
    </main>
  );
}

export function ViewportCanvas() {
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const scene = useStudioStore((s) => s.scene);

  if (isPlaying) {
    return <PlayTestViewport sceneData={scene} />;
  }
  return <EditorViewport />;
}
