"use client";

import { Canvas } from "@react-three/fiber";
import type { Mood, SceneId } from "@/components/genie/types";
import { RestaurantScene } from "@/components/restaurant/scene";

export default function RestaurantCanvas({
  scene,
  mood,
  reducedMotion,
}: {
  scene: SceneId;
  mood: Mood;
  reducedMotion: boolean;
}) {
  return (
    <Canvas
      dpr={[1, 1.6]}
      camera={{ position: [0, 1.7, 9.2], fov: 58, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      style={{ width: "100%", height: "100%" }}
    >
      <RestaurantScene scene={scene} mood={mood} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
