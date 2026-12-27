"use client";

import { useState } from "react";
import { visualForDish } from "@/components/genie/dish-photo";

const INK = "#241C17";
const CREAM = "#F4EFE6";
const PAPER = "#FFF9F2";
const CLAY = "#D4683A";
const DISH_FONT = 'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';
const UI_FONT = 'var(--font-outfit), Outfit, ui-sans-serif, sans-serif';

function plateFromSeed(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const value = hash >>> 0;
  return {
    hue: value % 360,
    tilt: (value % 17) - 8,
    rings: 2 + (value % 3),
  };
}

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
    minHeight: compact ? "4.5rem" : size === "lg" ? "8.5rem" : "6.5rem",
    aspectRatio: "1",
    borderRadius: compact ? "1rem" : "1.05rem",
    overflow: "hidden",
    background: PAPER,
    color: INK,
    fontFamily: UI_FONT,
  };

  if (showPhoto && photoSrc) {
    return (
      <div className="twiggy-plate" data-size={size} data-visual="photo" style={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoSrc}
          alt={name}
          loading="lazy"
          onError={() => setFailedSrc(photoSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
        <span
          className="twiggy-plate-name"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            padding: compact ? "0.28rem 0.3rem" : "0.45rem 0.55rem",
            background: "linear-gradient(transparent, rgb(36 28 23 / 78%))",
            color: PAPER,
            fontFamily: DISH_FONT,
            fontSize: compact ? "0.58rem" : "0.82rem",
            fontWeight: 600,
            lineHeight: 1.15,
            textAlign: "center",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: compact ? 2 : 3,
            WebkitBoxOrient: "vertical",
          }}
        >
          {name}
        </span>
      </div>
    );
  }

  const seed = (id && id.trim()) || name;
  const plate = visual.kind === "plate" ? visual : plateFromSeed(seed);
  const wash = `hsl(${plate.hue} 42% 88%)`;
  const rim = `hsl(${plate.hue} 38% 42%)`;
  const glaze = `hsl(${(plate.hue + 28) % 360} 46% 72%)`;

  return (
    <div
      className="twiggy-plate"
      data-size={size}
      data-visual="plate"
      data-dish-id={id ?? ""}
      style={{
        ...frame,
        background: `radial-gradient(circle at 30% 20%, ${PAPER}, ${wash} 62%, ${CREAM})`,
      }}
      role="img"
      aria-label={name}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          width: compact ? "78%" : "74%",
          aspectRatio: "1",
          borderRadius: "999px",
          background: PAPER,
          border: `${compact ? 3 : 5}px solid ${rim}`,
          boxShadow: `inset 0 0 0 ${compact ? 4 : 8}px ${glaze}, 0 8px 18px rgb(36 28 23 / 12%)`,
          transform: `rotate(${plate.tilt}deg)`,
        }}
      />
      {Array.from({ length: plate.rings }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={{
            position: "absolute",
            width: `${compact ? 18 + index * 10 : 22 + index * 12}%`,
            aspectRatio: "1",
            borderRadius: "999px",
            border: `1.5px solid ${index % 2 === 0 ? CLAY : rim}`,
            opacity: 0.45,
            transform: `rotate(${plate.tilt}deg)`,
          }}
        />
      ))}
      <span
        className="twiggy-plate-name"
        style={{
          position: "relative",
          zIndex: 1,
          color: INK,
          fontFamily: DISH_FONT,
          fontSize: compact ? "0.58rem" : size === "lg" ? "1.02rem" : "0.9rem",
          fontWeight: 600,
          letterSpacing: "-0.02em",
          textAlign: "center",
          lineHeight: 1.15,
          padding: compact ? "0.35rem" : "0.8rem",
          overflow: "hidden",
          display: "-webkit-box",
          WebkitLineClamp: compact ? 3 : 4,
          WebkitBoxOrient: "vertical",
          maxWidth: "86%",
        }}
      >
        {name}
      </span>
    </div>
  );
}
