/**
 * Scene blob storage helper.
 * When Cloudflare R2 binding `SCENES_BUCKET` is configured on globalThis/env,
 * scenes are written to R2 and only metadata is kept in Postgres.
 * Otherwise it gracefully falls back to storing inline JSONB in `game_versions`.
 */
export interface R2BucketLike {
  put(key: string, value: string | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ text(): Promise<string> } | null>;
  delete(key: string): Promise<void>;
}

export function getScenesBucket(): R2BucketLike | null {
  const g = globalThis as unknown as { SCENES_BUCKET?: R2BucketLike };
  return g.SCENES_BUCKET ?? null;
}

export async function putSceneBlob(gameId: string, versionId: string, sceneData: unknown): Promise<{
  storageKey: string | null;
  sizeBytes: number;
}> {
  const serialized = JSON.stringify(sceneData);
  const sizeBytes = new TextEncoder().encode(serialized).byteLength;
  const bucket = getScenesBucket();

  if (!bucket) {
    return { storageKey: null, sizeBytes };
  }

  const storageKey = `scenes/${gameId}/${versionId}.json`;
  await bucket.put(storageKey, serialized, {
    httpMetadata: { contentType: "application/json" },
  });
  return { storageKey, sizeBytes };
}

export async function getSceneBlob(storageKey: string): Promise<unknown | null> {
  const bucket = getScenesBucket();
  if (!bucket) return null;
  const obj = await bucket.get(storageKey);
  if (!obj) return null;
  return JSON.parse(await obj.text());
}
