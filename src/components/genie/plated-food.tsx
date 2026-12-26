"use client";

import { useState } from "react";

const FOOD_PHOTOS = {
  dosa: "/food/dosa.jpg",
  biryani: "/food/biryani.jpg",
  curry: "/food/curry.jpg",
  street: "/food/street.jpg",
  table: "/food/table.jpg",
} as const;

function photoForName(name: string): string {
  const value = name.toLowerCase();
  if (
    /\b(dosa|idli|upma|sambar)\b/.test(value) ||
    (/\bvada\b/.test(value) && !value.includes("pav"))
  ) {
    return FOOD_PHOTOS.dosa;
  }
  if (value.includes("biryani")) return FOOD_PHOTOS.biryani;
  if (/(pani puri|bhel|pav bhaji|vada pav|dabeli|chaat|kathi roll|pav)/.test(value)) {
    return FOOD_PHOTOS.street;
  }
  if (/(salad|custard|brownie|jamun|rasmalai|chikki|quinoa|millet|sprouts)/.test(value)) {
    return FOOD_PHOTOS.table;
  }
  if (
    /(curry|masala|paneer|dal|chicken|mutton|rogan|kadai|rice|noodle|manchurian|paratha|bhature|chole|thali|fish|prawn|crab|fry)/.test(
      value,
    )
  ) {
    return FOOD_PHOTOS.curry;
  }
  return FOOD_PHOTOS.table;
}

export function PlatedFood({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = photoForName(name);
  const failed = failedSrc === src;

  const compact = size === "sm";
  const frame = {
    position: "relative" as const,
    display: "grid",
    placeItems: "center",
    width: compact ? "4.5rem" : "100%",
    minWidth: compact ? "4.5rem" : undefined,
    height: compact ? "4.5rem" : "100%",
    minHeight: compact ? "4.5rem" : size === "lg" ? "8.5rem" : "6.5rem",
    aspectRatio: compact ? "1" : "1",
    borderRadius: compact ? "1rem" : "1.05rem",
    overflow: "hidden",
    background: "#2a1a12",
    color: "#F6EFE4",
    fontFamily: "var(--font-plus-jakarta), 'Plus Jakarta Sans', ui-sans-serif, sans-serif",
  };

  if (failed) {
    return (
      <div className="twiggy-plate" data-size={size} style={frame} role="img" aria-label={name}>
        <span
          className="twiggy-plate-name"
          style={{
            color: "#F6EFE4",
            fontSize: compact ? "0.62rem" : "0.92rem",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            textAlign: "center",
            lineHeight: 1.2,
            padding: compact ? "0.35rem" : "0.75rem",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: compact ? 3 : 4,
            WebkitBoxOrient: "vertical",
          }}
        >
          {name}
        </span>
      </div>
    );
  }

  return (
    <div className="twiggy-plate" data-size={size} style={frame}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() => setFailedSrc(src)}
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
