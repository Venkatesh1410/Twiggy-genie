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
  facade: string;
  trim: string;
  ground: string;
  ambient: number;
};

export const SCENE_THEMES: Record<Mood, SceneTheme> = {
  default: {
    sky: "#191815",
    fog: "#26231E",
    lamp: "#D0AD74",
    window: "#D0AD74",
    wood: "#26231E",
    wall: "#EEE9DF",
    floor: "#191815",
    leaf: "#26231E",
    facade: "#F7F3EA",
    trim: "#A7793D",
    ground: "#191815",
    ambient: 0.3,
  },
  jain: {
    sky: "#26231E",
    fog: "#26231E",
    lamp: "#F7F3EA",
    window: "#F7F3EA",
    wood: "#26231E",
    wall: "#EEE9DF",
    floor: "#191815",
    leaf: "#26231E",
    facade: "#F7F3EA",
    trim: "#D0AD74",
    ground: "#191815",
    ambient: 0.36,
  },
  night: {
    sky: "#191815",
    fog: "#191815",
    lamp: "#D0AD74",
    window: "#A7793D",
    wood: "#191815",
    wall: "#26231E",
    floor: "#191815",
    leaf: "#191815",
    facade: "#26231E",
    trim: "#A7793D",
    ground: "#191815",
    ambient: 0.14,
  },
  dessert: {
    sky: "#26231E",
    fog: "#26231E",
    lamp: "#F7F3EA",
    window: "#D0AD74",
    wood: "#26231E",
    wall: "#F7F3EA",
    floor: "#191815",
    leaf: "#26231E",
    facade: "#F7F3EA",
    trim: "#D0AD74",
    ground: "#191815",
    ambient: 0.38,
  },
  spicy: {
    sky: "#191815",
    fog: "#26231E",
    lamp: "#A7793D",
    window: "#A7793D",
    wood: "#191815",
    wall: "#EEE9DF",
    floor: "#191815",
    leaf: "#191815",
    facade: "#EEE9DF",
    trim: "#A7793D",
    ground: "#191815",
    ambient: 0.24,
  },
};

export function moodFromProfile(diet?: string, hour = new Date().getHours()): Mood {
  if (diet === "jain" || diet === "veg") return "jain";
  if (hour >= 22 || hour < 6) return "night";
  return "default";
}
