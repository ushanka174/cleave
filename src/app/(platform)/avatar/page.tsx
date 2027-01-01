"use client";

import { useEffect, useMemo, useState } from "react";
import { AvatarPreview3D } from "@/components/platform/AvatarPreview3D";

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
  "#dc2626", "#f6821f", "#2563eb", "#16a34a",
  "#eab308", "#7c3aed", "#1e293b", "#6b7280",
  "#f8fafc", "#0f172a",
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

type EditorTab = "colors" | "hats" | "faces" | "back";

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
  const [savedSkin, setSavedSkin] = useState<Skin>(INITIAL);
  const [activeTab, setActiveTab] = useState<EditorTab>("colors");
  const [activePart, setActivePart] = useState<(typeof BODY_PARTS)[number]["key"]>("torso");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/skin")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.skin) {
          const loaded = { ...INITIAL, ...d.skin };
          setSkin(loaded);
          setSavedSkin(loaded);
        }
      })
      .catch(() => {});
  }, []);

  const hasChanges = useMemo(
    () => JSON.stringify(skin) !== JSON.stringify(savedSkin),
    [skin, savedSkin]
  );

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
    if (res.ok) {
      const next = { ...INITIAL, ...(data.skin ?? skin) };
      setSkin(next);
      setSavedSkin(next);
      window.dispatchEvent(new Event("cleave:skin-changed"));
      setNotice({ text: "Avatar saved across your profile and worlds." });
    } else {
      setNotice({ text: data.error ?? "Could not save avatar.", isError: true });
    }
  };

  return (
    <div className="grid grid-cols-12 gap-5 pb-16">
      {/* Header */}
      <div className="col-span-12 flex flex-wrap items-end justify-between gap-4 border-b border-surface-line pb-4">
        <div>
          <h1 className="type-display text-white">Avatar</h1>
          <p className="type-meta mt-0.5 text-zinc-400">
            Customize colors, hats, faces, and back gear. Changes apply everywhere.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSkin(savedSkin)}
            disabled={!hasChanges || saving}
            className="type-meta rounded-lg border border-surface-line bg-surface-1 px-3.5 py-2 text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-40"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !hasChanges}
            className="type-meta rounded-lg bg-accent px-4 py-2 font-semibold text-zinc-950 transition-colors hover:bg-accent-hover disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>

      {notice && (
        <p
          className={`type-meta col-span-12 rounded-lg border px-3.5 py-2 ${
            notice.isError
              ? "border-red-500/40 bg-red-950/30 text-red-200"
              : "border-emerald-500/30 bg-emerald-950/20 text-emerald-200"
          }`}
        >
          {notice.text}
        </p>
      )}

      {/* Left: Sticky 3D Preview */}
      <div className="col-span-12 lg:sticky lg:top-16 lg:col-span-4 lg:self-start">
        <div className="rounded-2xl border border-surface-line bg-surface-1 p-3 shadow-card">
          <AvatarPreview3D skin={skin} />
        </div>
      </div>

      {/* Right: Tabbed Editor */}
      <div className="col-span-12 lg:col-span-8">
        <div className="overflow-hidden rounded-2xl border border-surface-line bg-surface-1 shadow-card">
          <div className="flex border-b border-surface-line bg-surface-0/60 px-2 pt-2">
            {(
              [
                { id: "colors", label: "Body Colors" },
                { id: "hats", label: "Hats" },
                { id: "faces", label: "Faces" },
                { id: "back", label: "Back Gear" },
              ] as Array<{ id: EditorTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`type-meta border-b-2 px-4 py-2.5 font-semibold transition-colors ${
                  activeTab === t.id
                    ? "border-accent text-white"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5">
            {activeTab === "colors" && (
              <div className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  {BODY_PARTS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setActivePart(p.key)}
                      className={`type-meta flex items-center gap-2 rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                        activePart === p.key
                          ? "border-accent bg-surface-2 text-white"
                          : "border-surface-line bg-surface-0 text-zinc-300 hover:border-zinc-500"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm border border-black/40"
                        style={{ backgroundColor: skin[p.key] }}
                      />
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-2.5 sm:grid-cols-8">
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set ${activePart} to ${hex}`}
                      onClick={() => setSkin((s) => ({ ...s, [activePart]: hex }))}
                      className={`aspect-square w-full rounded-lg border transition-transform hover:scale-105 ${
                        skin[activePart].toLowerCase() === hex.toLowerCase()
                          ? "border-accent ring-2 ring-accent/50"
                          : "border-white/15"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <label className="flex aspect-square w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-surface-line bg-surface-0 text-[10px] font-medium text-zinc-300 hover:border-zinc-400">
                    <span>Hex</span>
                    <input
                      type="color"
                      aria-label="Custom color"
                      value={skin[activePart]}
                      onChange={(e) => setSkin((s) => ({ ...s, [activePart]: e.target.value }))}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === "hats" && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {HATS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setSkin((s) => ({ ...s, hat: h.id }))}
                    className={`type-meta rounded-xl border px-3 py-3 text-center font-medium transition-all ${
                      skin.hat === h.id
                        ? "border-accent bg-surface-2 text-white shadow-card"
                        : "border-surface-line bg-surface-0 text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            )}

            {activeTab === "faces" && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                {FACES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSkin((s) => ({ ...s, face: f.id }))}
                    className={`type-meta rounded-xl border px-3 py-3 text-center font-medium transition-all ${
                      skin.face === f.id
                        ? "border-accent bg-surface-2 text-white shadow-card"
                        : "border-surface-line bg-surface-0 text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {activeTab === "back" && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {BACKS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSkin((s) => ({ ...s, back: b.id }))}
                    className={`type-meta rounded-xl border px-3 py-3 text-center font-medium transition-all ${
                      skin.back === b.id
                        ? "border-accent bg-surface-2 text-white shadow-card"
                        : "border-surface-line bg-surface-0 text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Explicit Unsaved Changes Sticky Bar */}
      {hasChanges && (
        <div className="fixed bottom-16 left-1/2 z-30 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-accent/50 bg-[#0f0f14]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md lg:bottom-5">
          <span className="type-meta font-medium text-white">Unsaved changes</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSkin(savedSkin)}
              className="type-meta rounded-md px-2.5 py-1 text-zinc-300 hover:text-white"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="type-meta rounded-md bg-accent px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
