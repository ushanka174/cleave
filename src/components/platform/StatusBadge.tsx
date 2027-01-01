"use client";

export type PresenceStatus = "ONLINE" | "OFFLINE" | "IN_GAME";

export function StatusDot({ status }: { status: PresenceStatus }) {
  const color =
    status === "IN_GAME"
      ? "bg-emerald-400"
      : status === "ONLINE"
        ? "bg-ink-strong"
        : "bg-ink-mute";
  return (
    <span
      className={`inline-block h-2.5 w-2.5 rounded-full ring-2 ring-surface-0 ${color}`}
      title={status.replace("_", " ")}
    />
  );
}
