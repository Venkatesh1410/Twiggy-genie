import type { Mood } from "@/components/genie/types";

export type SceneTheme = {
  sky: string;
  fog: string;
  lamp: string;
  window: string;
  wood: string;
  wall: string;
  floor: string;
  leaf: string;
  ambient: number;
};

export const SCENE_THEMES: Record<Mood, SceneTheme> = {
  default: {
    sky: "#2a1a28",
    fog: "#3a2430",
    lamp: "#ffd089",
    window: "#ffbf66",
    wood: "#6b3f24",
    wall: "#c9a27a",
    floor: "#8a5a32",
    leaf: "#3f6b3a",
    ambient: 0.38,
  },
  jain: {
    sky: "#243028",
    fog: "#2c3a30",
    lamp: "#dcecc8",
    window: "#c5ddb0",
    wood: "#5c4a32",
    wall: "#c5cbb0",
    floor: "#7a6848",
    leaf: "#4f7d48",
    ambient: 0.42,
  },
  night: {
    sky: "#120c14",
    fog: "#1a1016",
    lamp: "#ffb45a",
    window: "#ff9a3c",
    wood: "#4a2c1a",
    wall: "#8a6244",
    floor: "#5a3820",
    leaf: "#2d4a2a",
    ambient: 0.22,
  },
  dessert: {
    sky: "#3a2834",
    fog: "#4a3040",
    lamp: "#ffe0d2",
    window: "#ffd0c0",
    wood: "#7a4e3a",
    wall: "#e2c2b0",
    floor: "#a07058",
    leaf: "#6a8a62",
    ambient: 0.5,
  },
  spicy: {
    sky: "#2a1410",
    fog: "#3a1c14",
    lamp: "#ff9a3c",
    window: "#ff7a28",
    wood: "#6a3018",
    wall: "#c48458",
    floor: "#7a3e22",
    leaf: "#3d5a30",
    ambient: 0.34,
  },
};

export function moodFromProfile(diet?: string, hour = new Date().getHours()): Mood {
  if (diet === "jain" || diet === "veg") return "jain";
  if (hour >= 22 || hour < 6) return "night";
  return "default";
}
