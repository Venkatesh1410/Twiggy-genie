"use client";

import type { Mood, SceneId } from "@/components/genie/types";
import { RestaurantStill } from "@/components/restaurant/still";

export default function RestaurantCanvas({
  scene,
  mood,
}: {
  scene: SceneId;
  mood: Mood;
  reducedMotion: boolean;
}) {
  return <RestaurantStill scene={scene} mood={mood} />;
}
