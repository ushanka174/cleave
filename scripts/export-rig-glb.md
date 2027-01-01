# Exporting `originalRig.ts` to `.glb`

`src/engine/originalRig.ts` is ~2,344 lines of procedural Three.js geometry. Once you export it to a static `.glb`, `src/engine/rigLoader.ts` can load it on demand and cache it across all players so you can delete `originalRig.ts` from the client bundle.

## Quick Browser Export (One-Time)

1. Temporarily expose a helper on your local dev `/avatar` page (or any page that instantiates the rig):

```ts
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

export function downloadRigAsGlb(root: THREE.Object3D, filename = "player.glb") {
  const exporter = new GLTFExporter();
  exporter.parse(
    root,
    (result) => {
      if (!(result instanceof ArrayBuffer)) return;
      const blob = new Blob([result], { type: "model/gltf-binary" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    },
    (err) => console.error("GLB export failed:", err),
    { binary: true }
  );
}
```

2. Place the downloaded file at `public/assets/rigs/player.glb` (or upload it to Cloudflare R2 and set `NEXT_PUBLIC_PLAYER_RIG_GLB_URL`).
3. Verify animations/skin tinting against your exported mesh node names, then switch `runtime.ts` to use `clonePlayerRigGlb()` and remove `src/engine/originalRig.ts`.
