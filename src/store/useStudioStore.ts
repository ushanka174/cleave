import { create } from "zustand";
import type { SceneData, SceneObject, SceneObjectType, Vec3 } from "@/types/scene";
import { DEFAULT_BASEPLATE_SCENE } from "@/lib/default-scene";

import { APP_CONFIG } from "@/lib/constants";
const MAX_HISTORY = APP_CONFIG.studioMaxHistory;

interface StudioState {
  gameId: string | null;
  title: string;
  isPublished: boolean;
  isPlaying: boolean;
  isDirty: boolean;
  isSaving: boolean;
  selectedId: string | null;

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
  addObject: (type: SceneObjectType) => void;
  deleteObject: (id: string) => void;
  updateObject: (
    id: string,
    patch: Partial<Pick<SceneObject, "name" | "position" | "rotation" | "scale">>
  ) => void;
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
  scene: structuredClone(DEFAULT_BASEPLATE_SCENE),
  past: [],
  future: [],

  loadGame: ({ gameId, title, isPublished, scene }) =>
    set({
      gameId,
      title,
      isPublished,
      scene: structuredClone(scene),
      past: [],
      future: [],
      selectedId: null,
      isDirty: false,
    }),

  selectObject: (id) => set({ selectedId: id }),

  addObject: (type) =>
    set((state) => {
      const id = crypto.randomUUID();
      const newObj: SceneObject = {
        id,
        type,
        name: `${type.charAt(0).toUpperCase() + type.slice(1)}_${state.scene.objects.length + 1}`,
        position: [0, 1, 0] as Vec3,
        rotation: [0, 0, 0] as Vec3,
        scale: type === "part" ? [4, 1, 4] : [1, 1, 1],
        props: type === "part" ? { color: "#6d6862", anchored: true } : {},
      };
      return {
        past: pushHistory(state.past, state.scene),
        future: [],
        scene: { objects: [...state.scene.objects, newObj] },
        selectedId: id,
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

  updateObject: (id, patch) =>
    set((state) => ({
      past: pushHistory(state.past, state.scene),
      future: [],
      scene: {
        objects: state.scene.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      },
      isDirty: true,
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
