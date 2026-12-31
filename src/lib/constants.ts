/**
 * Central platform configuration.
 * Override any limit via environment variables without touching route handlers.
 */
export const APP_CONFIG = {
  friendRequestDailyLimit: Number(process.env.FRIEND_REQUEST_DAILY_LIMIT ?? 20),
  maxSceneBytes: Number(process.env.MAX_SCENE_BYTES ?? 5 * 1024 * 1024),
  sessionDays: Number(process.env.SESSION_DAYS ?? 30),
  studioMaxHistory: Number(process.env.STUDIO_MAX_HISTORY ?? 50),
  offlineGraceMs: Number(process.env.OFFLINE_GRACE_MS ?? 30_000),
  defaultMaxPlayers: Number(process.env.DEFAULT_MAX_PLAYERS ?? 24),
  defaultBaseplateThumb: "/assets/baseplate-thumb.jpg",
  defaultBaseplateTexture: "/assets/baseplate.jpg",
} as const;
