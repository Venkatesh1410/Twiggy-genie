"use client";

import { useState } from "react";

export function RestaurantStill({
  scene,
  mood,
}: {
  scene: "street" | "walking" | "table";
  mood: string;
}) {
  const [src, setSrc] = useState("/food/table.jpg");
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="twiggy-still"
      data-inside={scene !== "street" ? "true" : "false"}
      data-scene={scene}
      data-mood={mood}
      aria-hidden="true"
    >
      {failed ? null : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="twiggy-still-photo"
          src={src}
          alt=""
          onError={() => {
            if (src !== "/food/dosa.jpg") {
              setSrc("/food/dosa.jpg");
              return;
            }
            setFailed(true);
          }}
        />
      )}
    </div>
  );
}
