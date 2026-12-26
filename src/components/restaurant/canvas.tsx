"use client";

import { useEffect, useState } from "react";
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
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <Canvas
      dpr={[1, 1.6]}
      camera={{
        position: mobile ? [0, 1.85, 11.4] : [0, 1.7, 9.2],
        fov: mobile ? 68 : 62,
        near: 0.1,
        far: 60,
      }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      style={{ width: "100%", height: "100%" }}
    >
      <RestaurantScene scene={scene} mood={mood} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
