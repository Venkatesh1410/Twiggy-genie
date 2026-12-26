"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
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

class CanvasGuard extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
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
  const [canvasFailed, setCanvasFailed] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAfterPaint(true);
      setWebgl(detectWebGL());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const show3d = afterPaint && webgl === true && !canvasFailed;

  return (
    <div className="pointer-events-none absolute inset-0">
      <RestaurantStill scene={scene} mood={mood} />
      {show3d ? (
        <div className="absolute inset-0">
          <CanvasGuard onFail={() => setCanvasFailed(true)}>
            <RestaurantCanvas
              scene={scene}
              mood={mood}
              reducedMotion={reducedMotion}
            />
          </CanvasGuard>
        </div>
      ) : null}
      {afterPaint && (webgl === false || canvasFailed) ? (
        <p className="absolute bottom-3 left-3 z-10 max-w-[min(22rem,calc(100%-1.5rem))] rounded-md bg-black/55 px-2 py-1 text-xs text-white">
          3D is unavailable on this device. The still and full ordering stay open.
        </p>
      ) : null}
    </div>
  );
}
