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
    sky: "#1c3324",
    fog: "#24402c",
    lamp: "#d4f0b8",
    window: "#b7e09a",
    wood: "#4f5a34",
    wall: "#c5d6b0",
    floor: "#6d7a4a",
    leaf: "#3f8a45",
    ambient: 0.5,
  },
  night: {
    sky: "#07050a",
    fog: "#0c0a12",
    lamp: "#ffc078",
    window: "#e8a050",
    wood: "#2a1c18",
    wall: "#3d2c28",
    floor: "#241814",
    leaf: "#162418",
    ambient: 0.12,
  },
  dessert: {
    sky: "#4a3040",
    fog: "#5a3848",
    lamp: "#ffe4d8",
    window: "#ffd0c4",
    wood: "#8a5644",
    wall: "#f0d0c4",
    floor: "#b07a64",
    leaf: "#7a9a70",
    ambient: 0.58,
  },
  spicy: {
    sky: "#2c100c",
    fog: "#4a1810",
    lamp: "#ff7a22",
    window: "#ff5a14",
    wood: "#7a2c12",
    wall: "#d06a38",
    floor: "#8a3418",
    leaf: "#3d4a22",
    ambient: 0.3,
  },
};

export function moodFromProfile(diet?: string, hour = new Date().getHours()): Mood {
  if (diet === "jain" || diet === "veg") return "jain";
  if (hour >= 22 || hour < 6) return "night";
  return "default";
}
