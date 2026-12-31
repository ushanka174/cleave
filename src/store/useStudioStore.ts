import { create } from "zustand";
import type { SceneData, SceneObject, SceneObjectType, Vec3 } from "@/types/scene";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";
import { APP_CONFIG } from "@/lib/constants";

const MAX_HISTORY = APP_CONFIG.studioMaxHistory;

export type TransformMode = "select" | "translate" | "rotate" | "scale";

interface StudioState {
  gameId: string | null;
  title: string;
  isPublished: boolean;
  isPlaying: boolean;
  isDirty: boolean;
  isSaving: boolean;
  selectedId: string | null;
  transformMode: TransformMode;
  snapSize: number;
  showGrid: boolean;
  focusRequest: number;

  scene: SceneData;
  past: SceneData[];
  future: SceneData[];

  loadGame: (payload: {
    gameId: string;
    title: string;
    isPublished: boolean;
    scene: SceneData;
  }) => void;
  selectObject: (id: string | null) => void;
  setTransformMode: (mode: TransformMode) => void;
  setSnapSize: (size: number) => void;
  toggleGrid: () => void;
  requestFocus: () => void;
  addObject: (type: SceneObjectType) => void;
  duplicateObject: (id: string) => void;
  deleteObject: (id: string) => void;
  updateObject: (
    id: string,
    patch: Partial<Pick<SceneObject, "name" | "position" | "rotation" | "scale">>,
    skipHistory?: boolean
  ) => void;
  pushSnapshot: (snapshot: SceneData) => void;
  updateObjectProp: (id: string, key: string, value: string | number | boolean) => void;

  undo: () => void;
  redo: () => void;
  togglePlay: () => void;
  setSaving: (saving: boolean) => void;
  markSaved: () => void;
  markPublished: () => void;
}

function pushHistory(past: SceneData[], current: SceneData): SceneData[] {
  const next = [...past, structuredClone(current)];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  gameId: null,
  title: "Untitled Game",
  isPublished: false,
  isPlaying: false,
  isDirty: false,
  isSaving: false,
  selectedId: null,
  transformMode: "translate",
  snapSize: 1,
  showGrid: true,
  focusRequest: 0,
  scene: structuredClone(DEFAULT_BASEPLATE_SCENE),
  past: [],
  future: [],

  loadGame: ({ gameId, title, isPublished, scene }) =>
    set({
      gameId,
      title,
      isPublished,
      isPlaying: false,
      scene: structuredClone(scene),
      past: [],
      future: [],
      selectedId: null,
      isDirty: false,
    }),

  selectObject: (id) => set({ selectedId: id }),
  setTransformMode: (transformMode) => set({ transformMode }),
  setSnapSize: (snapSize) => set({ snapSize }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  requestFocus: () => set((s) => ({ focusRequest: s.focusRequest + 1 })),

  addObject: (type) =>
    set((state) => {
      const id = crypto.randomUUID();
      const idx = state.scene.objects.length + 1;
      const newObj: SceneObject =
        type === "spawn"
          ? {
              id,
              type,
              name: `Spawn_${idx}`,
              position: [0, 0.25, 0] as Vec3,
              rotation: [0, 0, 0] as Vec3,
              scale: [6, 0.5, 6] as Vec3,
              props: { color: "#d4d4d8", anchored: true },
            }
          : type === "light"
            ? {
                id,
                type,
                name: `Light_${idx}`,
                position: [0, 10, 0] as Vec3,
                rotation: [0, 0, 0] as Vec3,
                scale: [1, 1, 1] as Vec3,
                props: { color: "#fff7ed", intensity: 2, distance: 40 },
              }
            : type === "script"
              ? {
                  id,
                  type,
                  name: `Script_${idx}`,
                  position: [0, 4, 0] as Vec3,
                  rotation: [0, 0, 0] as Vec3,
                  scale: [1, 1, 1] as Vec3,
                  props: { enabled: true },
                }
              : {
                  id,
                  type: "part",
                  name: `Part_${idx}`,
                  position: [0, 2, 0] as Vec3,
                  rotation: [0, 0, 0] as Vec3,
                  scale: [4, 2, 4] as Vec3,
                  props: { color: "#a1a1aa", anchored: true },
                };
      return {
        past: pushHistory(state.past, state.scene),
        future: [],
        scene: { objects: [...state.scene.objects, newObj] },
        selectedId: id,
        isDirty: true,
      };
    }),

  duplicateObject: (id) =>
    set((state) => {
      const orig = state.scene.objects.find((o) => o.id === id);
      if (!orig) return state;
      const newId = crypto.randomUUID();
      const copy: SceneObject = {
        ...structuredClone(orig),
        id: newId,
        name: `${orig.name}_Copy`,
        position: [orig.position[0] + 2, orig.position[1], orig.position[2] + 2],
      };
      return {
        past: pushHistory(state.past, state.scene),
        future: [],
        scene: { objects: [...state.scene.objects, copy] },
        selectedId: newId,
        isDirty: true,
      };
    }),

  deleteObject: (id) =>
    set((state) => ({
      past: pushHistory(state.past, state.scene),
      future: [],
      scene: { objects: state.scene.objects.filter((o) => o.id !== id) },
      selectedId: state.selectedId === id ? null : state.selectedId,
      isDirty: true,
    })),

  updateObject: (id, patch, skipHistory = false) =>
    set((state) => ({
      past: skipHistory ? state.past : pushHistory(state.past, state.scene),
      future: skipHistory ? state.future : [],
      scene: {
        objects: state.scene.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      },
      isDirty: true,
    })),

  pushSnapshot: (snapshot) =>
    set((state) => ({
      past: pushHistory(state.past, snapshot),
      future: [],
    })),

  updateObjectProp: (id, key, value) =>
    set((state) => ({
      past: pushHistory(state.past, state.scene),
      future: [],
      scene: {
        objects: state.scene.objects.map((o) =>
          o.id === id ? { ...o, props: { ...o.props, [key]: value } } : o
        ),
      },
      isDirty: true,
    })),

  undo: () => {
    const { past, scene, future } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      scene: previous,
      future: [structuredClone(scene), ...future],
      isDirty: true,
    });
  },

  redo: () => {
    const { past, scene, future } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      past: [...past, structuredClone(scene)],
      scene: next,
      future: future.slice(1),
      isDirty: true,
    });
  },

  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setSaving: (isSaving) => set({ isSaving }),
  markSaved: () => set({ isDirty: false, isSaving: false }),
  markPublished: () => set({ isPublished: true, isDirty: false }),
}));
