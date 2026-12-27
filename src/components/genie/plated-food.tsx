"use client";

import { useState } from "react";
import { visualForDish } from "@/components/genie/dish-photo";

const IVORY = "#F4EFE6";
const ROOM = "#161311";
const GLASS = "rgb(28 24 21 / 82%)";
const WARM_LINE = "rgb(214 168 112 / 34%)";
const DISH_FONT = 'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';
const UI_FONT = 'var(--font-outfit), Outfit, ui-sans-serif, sans-serif';

export function PlatedFood({
  name,
  id,
  size = "md",
}: {
  name: string;
  id?: string;
  size?: "sm" | "md" | "lg";
}) {
  const visual = visualForDish({ id, name });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photoSrc = visual.kind === "photo" ? visual.src : null;
  const showPhoto = Boolean(photoSrc) && failedSrc !== photoSrc;

  const compact = size === "sm";
  const frame = {
    position: "relative" as const,
    display: "grid",
    placeItems: "center",
    width: compact ? "4.5rem" : "100%",
    minWidth: compact ? "4.5rem" : undefined,
    height: compact ? "4.5rem" : "100%",
    minHeight: compact ? "4.5rem" : size === "lg" ? "11.5rem" : "8.5rem",
    aspectRatio: compact ? "1" : size === "lg" ? "4 / 3" : "1",
    borderRadius: compact ? "1rem" : "1.25rem",
    overflow: "hidden",
    background: ROOM,
    color: IVORY,
    fontFamily: UI_FONT,
    border: `1px solid ${WARM_LINE}`,
  };

  if (showPhoto && photoSrc) {
    return (
      <div className="twiggy-plate" data-size={size} data-visual="photo" style={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoSrc}
          alt={name}
          loading="eager"
          onError={() => setFailedSrc(photoSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="twiggy-plate"
      data-size={size}
      data-visual="fallback"
      data-dish-id={id ?? ""}
      style={{
        ...frame,
        background: `linear-gradient(160deg, ${GLASS}, ${ROOM})`,
      }}
      role="img"
      aria-label={name}
    >
      <span
        className="twiggy-plate-name"
        style={{
          position: "relative",
          zIndex: 1,
          color: IVORY,
          fontFamily: DISH_FONT,
          fontSize: compact ? "0.82rem" : size === "lg" ? "1.15rem" : "1rem",
          fontWeight: 600,
          letterSpacing: "-0.02em",
          textAlign: "center",
          lineHeight: 1.2,
          padding: compact ? "0.4rem" : "0.9rem",
          overflow: "hidden",
          display: "-webkit-box",
          WebkitLineClamp: compact ? 3 : 4,
          WebkitBoxOrient: "vertical",
          maxWidth: "88%",
        }}
      >
        {name}
      </span>
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: "12%",
          borderRadius: "999px",
          border: `1px solid ${WARM_LINE}`,
          boxShadow: `inset 0 0 0 10px rgb(22 19 17 / 55%)`,
          opacity: 0.7,
        }}
      />
    </div>
  );
}
