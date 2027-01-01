import { z } from "zod";

import { APP_CONFIG } from "@/lib/constants";
export const MAX_SCENE_BYTES = APP_CONFIG.maxSceneBytes;

const finiteNum = z.number().finite();
const vec3Schema = z.tuple([finiteNum, finiteNum, finiteNum]);
const propValueSchema = z.union([z.string().max(16384), finiteNum, z.boolean()]);

export const sceneObjectSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(["part", "spawn", "light", "script"]),
  name: z.string().min(1).max(100),
  position: vec3Schema,
  rotation: vec3Schema,
  scale: vec3Schema,
  props: z
    .record(z.string().min(1).max(64), propValueSchema)
    .refine((obj) => Object.keys(obj).length <= 64, "Too many object props"),
});

export const uiNodeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(["panel", "text", "button", "bar"]),
  anchor: z.enum([
    "top-left",
    "top-center",
    "top-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
  ]),
  label: z.string().max(120),
  value: z.string().max(120).optional(),
  event: z.string().max(64).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const sceneDataSchema = z.object({
  objects: z.array(sceneObjectSchema).max(10_000),
  uiNodes: z.array(uiNodeSchema).max(50).optional(),
});

export function validateSceneSize(
  raw: unknown
): { ok: true; bytes: number } | { ok: false; error: string } {
  const bytes = new TextEncoder().encode(JSON.stringify(raw)).byteLength;
  if (bytes > MAX_SCENE_BYTES) {
    return {
      ok: false,
      error: `sceneData exceeds ${MAX_SCENE_BYTES} byte limit (got ${bytes})`,
    };
  }
  return { ok: true, bytes };
}
