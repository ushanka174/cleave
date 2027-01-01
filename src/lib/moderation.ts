const MAX_CHAT_LENGTH = 280;

// Starter word list — expand or swap with a dedicated moderation API as you grow
const BLOCKED_WORDS = ["slur1", "slur2", "badword"];

export function sanitizeChatMessage(raw: string): string {
  const trimmed = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_CHAT_LENGTH);
  if (!trimmed) return "";

  let filtered = trimmed;
  for (const word of BLOCKED_WORDS) {
    const pattern = new RegExp(`\\b${word}\\b`, "gi");
    filtered = filtered.replace(pattern, "*".repeat(word.length));
  }
  return filtered;
}
