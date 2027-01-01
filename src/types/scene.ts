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

export type UiNodeType = "panel" | "text" | "button" | "bar";

export type UiAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface UiNode {
  id: string;
  type: UiNodeType;
  anchor: UiAnchor;
  label: string;
  value?: string; // e.g. "{{score}}" or "75"
  event?: string; // fired on button click into script sandbox
  color?: string; // hex accent color
}

export interface SceneData {
  objects: SceneObject[];
  uiNodes?: UiNode[];
}
