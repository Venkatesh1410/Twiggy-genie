"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Mood, SceneId } from "@/components/genie/types";
import { RestaurantStill } from "@/components/restaurant/still";

const RestaurantCanvas = dynamic(() => import("@/components/restaurant/canvas"), {
  ssr: false,
  loading: () => null,
});

function detectWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl") || canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

export function RestaurantStage({
  scene,
  mood,
  reducedMotion,
}: {
  scene: SceneId;
  mood: Mood;
  reducedMotion: boolean;
}) {
  const [afterPaint, setAfterPaint] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAfterPaint(true);
      setWebgl(detectWebGL());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const show3d = afterPaint && webgl === true;

  return (
    <div className="pointer-events-none absolute inset-0">
      <RestaurantStill inside={scene !== "street"} mood={mood} />
      {show3d ? (
        <div className="absolute inset-0">
          <RestaurantCanvas
            scene={scene}
            mood={mood}
            reducedMotion={reducedMotion}
          />
        </div>
      ) : null}
      {afterPaint && webgl === false ? (
        <p className="absolute top-16 left-3 rounded-md bg-black/45 px-2 py-1 text-xs text-white">
          3D is unavailable on this device. The still and full ordering stay open.
        </p>
      ) : null}
    </div>
  );
}
