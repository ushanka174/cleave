"use client";

import type { AvatarSkin } from "@/engine/playerRig";

interface AvatarHeadIconProps {
  username: string;
  skin?: Partial<AvatarSkin> | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  online?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarHeadIconProps["size"]>, string> = {
  xs: "h-6 w-6",
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-14 w-14",
  xl: "h-20 w-20",
};

/**
 * Roblox-style circular headshot badge reflecting the player's actual
 * head skin color, facial expression, and hat silhouette.
 */
export function AvatarHeadIcon({
  username,
  skin,
  size = "sm",
  online,
  className = "",
}: AvatarHeadIconProps) {
  const headColor = skin?.head || "#f5d0b5";
  const torsoColor = skin?.torso || "#334155";
  const face = skin?.face || "smile";
  const hat = skin?.hat || "none";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-surface-2 ${SIZE_CLASSES[size]} ${className}`}
      title={username}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
        {/* Background radial tint */}
        <rect width="64" height="64" fill="#383330" />

        {/* Shoulders / Torso */}
        <rect x="12" y="46" width="40" height="22" rx="10" fill={torsoColor} />

        {/* Blocky rounded head */}
        <rect
          x="17"
          y="16"
          width="30"
          height="32"
          rx="8"
          fill={headColor}
          stroke="rgba(0,0,0,0.18)"
          strokeWidth="1.5"
        />

        {/* Subtle head highlight */}
        <rect x="20" y="19" width="7" height="16" rx="3.5" fill="rgba(255,255,255,0.16)" />

        {/* Hat silhouettes */}
        {hat === "crown" && (
          <path d="M18 19 L21 8 L28 14 L32 6 L36 14 L43 8 L46 19 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="1.5" />
        )}
        {hat === "wizard" && (
          <>
            <ellipse cx="32" cy="18" rx="20" ry="4" fill="#4f46e5" />
            <path d="M21 18 L32 3 L43 18 Z" fill="#6366f1" />
          </>
        )}
        {hat === "cap" && (
          <>
            <path d="M16 20 Q32 8 48 20 Z" fill="#ef4444" />
            <rect x="28" y="18" width="22" height="4.5" rx="2" fill="#b91c1c" />
          </>
        )}
        {hat === "halo" && (
          <ellipse cx="32" cy="9" rx="14" ry="3.5" fill="none" stroke="#fde047" strokeWidth="3" />
        )}
        {hat === "helmet" || hat === "knight" || hat === "viking" ? (
          <>
            <path d="M15 24 Q32 7 49 24 L47 20 L17 20 Z" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
            <rect x="29" y="12" width="6" height="12" rx="2" fill="#facc15" />
          </>
        ) : null}
        {hat === "tophat" && (
          <>
            <rect x="14" y="16" width="36" height="4" rx="2" fill="#18181b" />
            <rect x="21" y="4" width="22" height="13" rx="1.5" fill="#27272a" />
            <rect x="21" y="13" width="22" height="3" fill="#f7f5f0" />
          </>
        )}
        {hat === "beanie" && (
          <path d="M16 22 Q32 6 48 22 Z" fill="#f7f5f0" />
        )}
        {hat === "headphones" && (
          <>
            <path d="M16 28 Q16 10 32 10 Q48 10 48 28" fill="none" stroke="#27272a" strokeWidth="4" />
            <rect x="12" y="25" width="6" height="11" rx="3" fill="#f7f5f0" />
            <rect x="46" y="25" width="6" height="11" rx="3" fill="#f7f5f0" />
          </>
        )}

        {/* Facial expressions */}
        {face === "angry" ? (
          <>
            <path d="M23 28 L29 30" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M41 28 L35 30" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="26" cy="33" r="2.2" fill="#18181b" />
            <circle cx="38" cy="33" r="2.2" fill="#18181b" />
            <path d="M26 41 Q32 37 38 41" fill="none" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : face === "cool" || face === "shades" ? (
          <>
            <rect x="20" y="28" width="11" height="7" rx="2" fill="#090b10" />
            <rect x="33" y="28" width="11" height="7" rx="2" fill="#090b10" />
            <line x1="30" y1="31" x2="34" y2="31" stroke="#090b10" strokeWidth="2" />
            <path d="M27 40 Q32 43 38 39" fill="none" stroke="#18181b" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : face === "surprised" || face === "shocked" ? (
          <>
            <circle cx="26" cy="30" r="2.6" fill="#18181b" />
            <circle cx="38" cy="30" r="2.6" fill="#18181b" />
            <circle cx="32" cy="40" r="3.4" fill="#18181b" />
          </>
        ) : face === "wink" ? (
          <>
            <circle cx="26" cy="31" r="2.4" fill="#18181b" />
            <path d="M35 31 Q38 28 41 31" fill="none" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M26 39 Q32 44 38 39" fill="none" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="26" cy="31" r="2.4" fill="#18181b" />
            <circle cx="38" cy="31" r="2.4" fill="#18181b" />
            <path d="M25.5 38.5 Q32 44 38.5 38.5" fill="none" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
      </svg>

      {typeof online === "boolean" && (
        <span
          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-surface-0 ${
            online ? "bg-emerald-400" : "bg-ink-mute"
          }`}
        />
      )}
    </span>
  );
}
