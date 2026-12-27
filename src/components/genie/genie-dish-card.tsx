"use client";

import { useState, type CSSProperties, type Ref } from "react";

export type GenieDishFacts = {
  name: string | null;
  restaurant: string | null;
  price: number | null;
  quantity: number | null;
  diet: string | null;
  allergens: string[] | null;
  kitchenMinutes: number | null;
  roadMinutes: number | null;
  expectedDeliveryMinutes: number | null;
  osmProofUrl: string | null;
};

const IVORY = "#F4EFE6";
const STONE = "#C9B8A6";
const AMBER = "#E8A15A";
const INK = "#241C17";
const DISPLAY = 'var(--font-fraunces, "Fraunces"), "Fraunces", ui-serif, Georgia, serif';
const SANS = 'var(--font-outfit, "Outfit"), "Outfit", ui-sans-serif, system-ui, sans-serif';
const SIZE_SUFFIX = /\s*\((?:Regular|Large|Special|Combo)\)\s*$/i;

function factText(value: string | null | undefined) {
  return value && value.trim() ? value : "—";
}

function dietLabel(diet: string | null) {
  if (!diet) return "—";
  if (diet === "veg") return "Veg";
  if (diet === "egg") return "Egg";
  if (diet === "nonveg") return "Non-veg";
  if (diet === "jain") return "Jain";
  return diet.replaceAll("_", " ");
}

function priceLabel(price: number | null, quantity: number | null) {
  if (typeof price !== "number" || !Number.isFinite(price)) return "—";
  if (typeof quantity === "number" && quantity > 1) {
    return `₹${price} · ${quantity}`;
  }
  return `₹${price}`;
}

function etaLabel(facts: GenieDishFacts) {
  if (typeof facts.expectedDeliveryMinutes === "number" && Number.isFinite(facts.expectedDeliveryMinutes)) {
    return `${facts.expectedDeliveryMinutes} min`;
  }
  if (
    typeof facts.kitchenMinutes === "number" &&
    Number.isFinite(facts.kitchenMinutes) &&
    typeof facts.roadMinutes === "number" &&
    Number.isFinite(facts.roadMinutes)
  ) {
    return `${facts.kitchenMinutes + facts.roadMinutes} min`;
  }
  if (typeof facts.kitchenMinutes === "number" && Number.isFinite(facts.kitchenMinutes)) {
    return `${facts.kitchenMinutes} min`;
  }
  return "—";
}

function dishPhotoSlug(name: string) {
  const base = name.replace(SIZE_SUFFIX, "").trim();
  return base
    .toLowerCase()
    .replace(/[()]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function dishPhotoSrc(name: string | null) {
  if (!name?.trim()) return null;
  const slug = dishPhotoSlug(name);
  return slug ? `/food/dishes/${slug}.jpg` : null;
}

const factLine: CSSProperties = {
  margin: 0,
  fontFamily: SANS,
  fontSize: "0.98rem",
  lineHeight: 1.45,
  color: STONE,
  overflowWrap: "anywhere",
};

export function GenieDishCard({
  facts,
  yesDisabled,
  onYes,
  yesRef,
}: {
  facts: GenieDishFacts;
  yesDisabled?: boolean;
  onYes: () => void;
  yesRef?: Ref<HTMLButtonElement>;
}) {
  const photoSrc = dishPhotoSrc(facts.name);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = Boolean(photoSrc) && failedSrc !== photoSrc;
  const allergens =
    facts.allergens && facts.allergens.length > 0
      ? facts.allergens.map((item) => item.replaceAll("_", " ")).join(", ")
      : null;

  return (
    <article
      className="genie-dish-card"
      style={{
        display: "grid",
        gap: "0.95rem",
        padding: "1.05rem 1.05rem 1.15rem",
        borderRadius: "1.35rem",
        background: "rgb(244 239 230 / 10%)",
        color: IVORY,
        border: "1px solid rgb(244 239 230 / 16%)",
        boxShadow: "0 18px 40px rgb(0 0 0 / 28%), inset 0 1px 0 rgb(255 255 255 / 10%)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        fontFamily: SANS,
      }}
    >
      {showPhoto && photoSrc ? (
        <img
          src={photoSrc}
          alt={facts.name ?? "Dish"}
          onError={() => setFailedSrc(photoSrc)}
          style={{
            display: "block",
            width: "100%",
            height: "9.5rem",
            objectFit: "cover",
            borderRadius: "1.05rem",
            background: "rgb(244 239 230 / 8%)",
          }}
        />
      ) : null}
      <div>
        <h2
          style={{
            margin: 0,
            fontFamily: DISPLAY,
            fontSize: "1.55rem",
            lineHeight: 1.15,
            fontWeight: 560,
            letterSpacing: "-0.02em",
            color: IVORY,
          }}
        >
          {factText(facts.name)}
        </h2>
        <p style={{ ...factLine, marginTop: "0.4rem" }}>{factText(facts.restaurant)}</p>
      </div>
      <p
        style={{
          margin: 0,
          fontFamily: SANS,
          fontSize: "1.08rem",
          fontWeight: 600,
          color: IVORY,
        }}
      >
        {priceLabel(facts.price, facts.quantity)}
      </p>
      <p style={factLine}>
        {[dietLabel(facts.diet), etaLabel(facts), allergens].filter((item) => item && item !== "—").join(" · ") ||
          "—"}
      </p>
      {facts.osmProofUrl ? (
        <a
          href={facts.osmProofUrl}
          target="_blank"
          rel="noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            minWidth: 44,
            padding: "0.55rem 0.9rem",
            borderRadius: 999,
            border: "1px solid rgb(244 239 230 / 18%)",
            color: IVORY,
            fontFamily: SANS,
            fontSize: "0.95rem",
            fontWeight: 500,
            textDecoration: "none",
          }}
        >
          Open map
        </a>
      ) : null}
      <button
        ref={yesRef}
        type="button"
        onClick={onYes}
        disabled={yesDisabled}
        style={{
          minHeight: 44,
          minWidth: 44,
          width: "100%",
          border: 0,
          borderRadius: 999,
          background: AMBER,
          color: INK,
          fontFamily: SANS,
          fontSize: "1.05rem",
          fontWeight: 600,
          letterSpacing: "0.04em",
          cursor: yesDisabled ? "not-allowed" : "pointer",
          opacity: yesDisabled ? 0.55 : 1,
        }}
      >
        Yes
      </button>
    </article>
  );
}
