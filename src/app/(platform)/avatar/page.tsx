"use client";

import { useEffect, useState } from "react";

const FACES = [
  { id: "smile", label: "Smile" },
  { id: "grin", label: "Grin" },
  { id: "cool", label: "Cool" },
  { id: "wink", label: "Wink" },
  { id: "smug", label: "Smug" },
  { id: "angry", label: "Angry" },
  { id: "surprised", label: "Whoa" },
  { id: "happy", label: "Happy" },
  { id: "sleepy", label: "Sleepy" },
  { id: "hurt", label: "Ouch" },
];

const HATS = [
  { id: "none", label: "None" },
  { id: "hood", label: "Hood" },
  { id: "crown", label: "Crown" },
  { id: "winghelm", label: "Wing Helm" },
  { id: "tophat", label: "Top Hat" },
  { id: "cap", label: "Cap" },
  { id: "wizard", label: "Wizard" },
  { id: "halo", label: "Halo" },
  { id: "bandana", label: "Bandana" },
  { id: "horns", label: "Horns" },
];

const BACKS = [
  { id: "none", label: "None" },
  { id: "cape", label: "Cape" },
  { id: "wings", label: "Wings" },
  { id: "darkwings", label: "Dark Wing" },
  { id: "katana", label: "Katanas" },
  { id: "shield", label: "Shield" },
  { id: "jetpack", label: "Jetpack" },
];

const BODY_PARTS = [
  { key: "head", label: "Head" },
  { key: "torso", label: "Torso" },
  { key: "leftArm", label: "Left Arm" },
  { key: "rightArm", label: "Right Arm" },
  { key: "leftLeg", label: "Left Leg" },
  { key: "rightLeg", label: "Right Leg" },
] as const;

const SWATCHES = [
  "#fcd5b5", "#f1c27d", "#c68642", "#8d5524",
  "#dc2626", "#2563eb", "#16a34a", "#eab308",
  "#7c3aed", "#1e293b", "#6b7280", "#f8fafc",
];

type Skin = {
  head: string;
  torso: string;
  leftArm: string;
  rightArm: string;
  leftLeg: string;
  rightLeg: string;
  face: string;
  hat: string;
  back: string;
};

const INITIAL: Skin = {
  head: "#fcd5b5",
  torso: "#dc2626",
  leftArm: "#fcd5b5",
  rightArm: "#fcd5b5",
  leftLeg: "#1e293b",
  rightLeg: "#1e293b",
  face: "smile",
  hat: "none",
  back: "none",
};

export default function AvatarPage() {
  const [skin, setSkin] = useState<Skin>(INITIAL);
  const [activePart, setActivePart] = useState<typeof BODY_PARTS[number]["key"]>("torso");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/skin")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.skin) setSkin({ ...INITIAL, ...d.skin });
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    const res = await fetch("/api/skin", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skin),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    setNotice(res.ok ? "Saved avatar." : data.error ?? "Could not save avatar.");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Avatar</h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Customize colors, hat, face, and back accessory for your block avatar.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>

      {notice && (
        <p className="rounded border border-surface-line bg-surface-1 px-3 py-2 text-xs text-zinc-200">
          {notice}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        {/* Clean flat block avatar preview */}
        <div className="flex flex-col items-center justify-center rounded-lg border border-surface-line bg-surface-1 p-6">
          <div className="relative flex flex-col items-center">
            {skin.hat !== "none" && (
              <span className="mb-1 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Hat: {skin.hat}
              </span>
            )}
            {/* Head */}
            <div
              onClick={() => setActivePart("head")}
              className="flex h-16 w-16 cursor-pointer items-center justify-center rounded border border-black/30 text-[11px] font-mono font-bold text-black/70"
              style={{ backgroundColor: skin.head }}
            >
              {skin.face}
            </div>
            {/* Torso + Arms */}
            <div className="mt-1 flex items-start gap-1">
              <div
                onClick={() => setActivePart("leftArm")}
                className="h-24 w-9 cursor-pointer rounded border border-black/30"
                style={{ backgroundColor: skin.leftArm }}
              />
              <div
                onClick={() => setActivePart("torso")}
                className="h-24 w-20 cursor-pointer rounded border border-black/30"
                style={{ backgroundColor: skin.torso }}
              />
              <div
                onClick={() => setActivePart("rightArm")}
                className="h-24 w-9 cursor-pointer rounded border border-black/30"
                style={{ backgroundColor: skin.rightArm }}
              />
            </div>
            {/* Legs */}
            <div className="mt-1 flex gap-1">
              <div
                onClick={() => setActivePart("leftLeg")}
                className="h-24 w-9.5 cursor-pointer rounded border border-black/30"
                style={{ width: 38, backgroundColor: skin.leftLeg }}
              />
              <div
                onClick={() => setActivePart("rightLeg")}
                className="h-24 w-9.5 cursor-pointer rounded border border-black/30"
                style={{ width: 38, backgroundColor: skin.rightLeg }}
              />
            </div>
            {skin.back !== "none" && (
              <span className="mt-3 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Back: {skin.back}
              </span>
            )}
          </div>
          <p className="mt-4 text-xs text-zinc-500">Click any body part to recolor</p>
        </div>

        {/* Controls */}
        <div className="space-y-6">
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-white">Body Colors</h2>
            <div className="flex flex-wrap gap-1.5">
              {BODY_PARTS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setActivePart(p.key)}
                  className={`rounded border px-2.5 py-1 text-xs font-medium ${
                    activePart === p.key
                      ? "border-zinc-100 bg-surface-2 text-white"
                      : "border-surface-line bg-surface-1 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  aria-label={`Set ${activePart} to ${hex}`}
                  onClick={() => setSkin((s) => ({ ...s, [activePart]: hex }))}
                  className={`h-7 w-7 rounded border ${
                    skin[activePart].toLowerCase() === hex.toLowerCase()
                      ? "border-white ring-2 ring-white/40"
                      : "border-black/40"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                aria-label="Custom color"
                value={skin[activePart]}
                onChange={(e) => setSkin((s) => ({ ...s, [activePart]: e.target.value }))}
                className="h-7 w-9 cursor-pointer rounded border border-surface-line bg-surface-1"
              />
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">Hat</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {HATS.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setSkin((s) => ({ ...s, hat: h.id }))}
                  className={`rounded border px-2 py-2 text-xs font-medium ${
                    skin.hat === h.id
                      ? "border-accent bg-accent/15 text-white"
                      : "border-surface-line bg-surface-1 text-zinc-300 hover:bg-surface-2"
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">Face</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {FACES.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSkin((s) => ({ ...s, face: f.id }))}
                  className={`rounded border px-2 py-2 text-xs font-medium ${
                    skin.face === f.id
                      ? "border-accent bg-accent/15 text-white"
                      : "border-surface-line bg-surface-1 text-zinc-300 hover:bg-surface-2"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-white">Back Accessory</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BACKS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSkin((s) => ({ ...s, back: b.id }))}
                  className={`rounded border px-2 py-2 text-xs font-medium ${
                    skin.back === b.id
                      ? "border-accent bg-accent/15 text-white"
                      : "border-surface-line bg-surface-1 text-zinc-300 hover:bg-surface-2"
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
