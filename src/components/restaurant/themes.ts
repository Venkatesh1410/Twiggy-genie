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
    sky: "#F6EFE4",
    fog: "#F6EFE4",
    lamp: "#E36A2C",
    window: "#E08A3C",
    wood: "#3A2418",
    wall: "#F6EFE4",
    floor: "#EFE4D4",
    leaf: "#C4512A",
    facade: "#F6EFE4",
    trim: "#C4512A",
    ground: "#EFE4D4",
    ambient: 0.72,
  },
  jain: {
    sky: "#F8F1E6",
    fog: "#F8F1E6",
    lamp: "#E08A3C",
    window: "#E08A3C",
    wood: "#3A2418",
    wall: "#F8F1E6",
    floor: "#F3E8D8",
    leaf: "#C4512A",
    facade: "#F8F1E6",
    trim: "#E08A3C",
    ground: "#F3E8D8",
    ambient: 0.78,
  },
  night: {
    sky: "#F3E6D4",
    fog: "#F3E6D4",
    lamp: "#E36A2C",
    window: "#C4512A",
    wood: "#3A2418",
    wall: "#F3E6D4",
    floor: "#E8D7C2",
    leaf: "#C4512A",
    facade: "#F3E6D4",
    trim: "#C4512A",
    ground: "#E8D7C2",
    ambient: 0.58,
  },
  dessert: {
    sky: "#F8F0E4",
    fog: "#F8F0E4",
    lamp: "#E08A3C",
    window: "#E36A2C",
    wood: "#3A2418",
    wall: "#F8F0E4",
    floor: "#F1E4D2",
    leaf: "#C4512A",
    facade: "#F8F0E4",
    trim: "#E08A3C",
    ground: "#F1E4D2",
    ambient: 0.76,
  },
  spicy: {
    sky: "#F6EFE4",
    fog: "#F6EFE4",
    lamp: "#C4512A",
    window: "#E36A2C",
    wood: "#3A2418",
    wall: "#F6EFE4",
    floor: "#EFE0CC",
    leaf: "#C4512A",
    facade: "#F6EFE4",
    trim: "#C4512A",
    ground: "#EFE0CC",
    ambient: 0.68,
  },
};

export function moodFromProfile(diet?: string, hour = new Date().getHours()): Mood {
  if (diet === "jain") return "jain";
  if (hour >= 22 || hour < 6) return "night";
  return "default";
}
