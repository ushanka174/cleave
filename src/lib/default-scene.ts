import type { SceneData } from "@/types/scene";

export const DEFAULT_BASEPLATE_SCENE: SceneData = {
  objects: [
    {
      id: "baseplate",
      type: "part",
      name: "Baseplate",
      position: [0, -1, 0],
      rotation: [0, 0, 0],
      scale: [256, 2, 256],
      props: {
        color: "#6b7280",
        isBaseplate: true,
        texture: "grid",
        gridColor: "#4b5563",
        gridSize: 4,
        anchored: true,
      },
    },
    {
      id: "spawn_location",
      type: "spawn",
      name: "SpawnLocation",
      position: [0, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [6, 1, 6],
      props: {
        color: "#9ca3af",
        neutral: true,
        anchored: true,
      },
    },
  ],
};
