"use client";

import type { Mood, SceneId } from "@/components/genie/types";
import { RestaurantStill } from "@/components/restaurant/still";

export function RestaurantStage({
  scene,
  mood,
}: {
  scene: SceneId;
  mood: Mood;
  reducedMotion: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <RestaurantStill scene={scene} mood={mood} />
      <div className="twiggy-stage-veil" />
    </div>
  );
}
