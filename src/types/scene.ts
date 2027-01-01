export type Vec3 = [number, number, number];

export type SceneObjectType = "part" | "spawn" | "light" | "script";

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  name: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  props: Record<string, string | number | boolean>;
}

export interface SceneData {
  objects: SceneObject[];
}
