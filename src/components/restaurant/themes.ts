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
    sky: "#1C1C1C",
    fog: "#242424",
    lamp: "#E0B15A",
    window: "#E0B15A",
    wood: "#242424",
    wall: "#242424",
    floor: "#1C1C1C",
    leaf: "#242424",
    facade: "#242424",
    trim: "#C9963A",
    ground: "#1C1C1C",
    ambient: 0.28,
  },
  jain: {
    sky: "#1C1C1C",
    fog: "#242424",
    lamp: "#F0D7A2",
    window: "#F0D7A2",
    wood: "#242424",
    wall: "#2A2A2A",
    floor: "#1C1C1C",
    leaf: "#242424",
    facade: "#2A2A2A",
    trim: "#E0B15A",
    ground: "#1C1C1C",
    ambient: 0.34,
  },
  night: {
    sky: "#141414",
    fog: "#1C1C1C",
    lamp: "#E0B15A",
    window: "#C9963A",
    wood: "#1C1C1C",
    wall: "#1C1C1C",
    floor: "#141414",
    leaf: "#1C1C1C",
    facade: "#1C1C1C",
    trim: "#C9963A",
    ground: "#141414",
    ambient: 0.12,
  },
  dessert: {
    sky: "#1C1C1C",
    fog: "#242424",
    lamp: "#F0D7A2",
    window: "#E0B15A",
    wood: "#242424",
    wall: "#2A241C",
    floor: "#1C1C1C",
    leaf: "#242424",
    facade: "#2A241C",
    trim: "#E0B15A",
    ground: "#1C1C1C",
    ambient: 0.36,
  },
  spicy: {
    sky: "#1C1C1C",
    fog: "#242424",
    lamp: "#D4923A",
    window: "#D4923A",
    wood: "#1C1C1C",
    wall: "#2A2018",
    floor: "#1C1C1C",
    leaf: "#1C1C1C",
    facade: "#2A2018",
    trim: "#C9963A",
    ground: "#1C1C1C",
    ambient: 0.22,
  },
};

export function moodFromProfile(diet?: string, hour = new Date().getHours()): Mood {
  if (diet === "jain") return "jain";
  if (hour >= 22 || hour < 6) return "night";
  return "default";
}
