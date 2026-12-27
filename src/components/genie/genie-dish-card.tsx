"use client";

import type { CSSProperties, Ref } from "react";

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
const INK = "#241C17";
const SAFFRON = "#E8A15A";
const MUTED = "#6B5346";
const DISPLAY = 'var(--font-fraunces, "Fraunces"), "Fraunces", ui-serif, Georgia, serif';
const SANS = 'var(--font-outfit, "Outfit"), "Outfit", ui-sans-serif, system-ui, sans-serif';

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

const rowLabel: CSSProperties = {
  margin: 0,
  fontFamily: SANS,
  fontSize: "0.72rem",
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color: MUTED,
  fontWeight: 500,
};

const rowValue: CSSProperties = {
  margin: "0.18rem 0 0",
  fontFamily: SANS,
  fontSize: "0.98rem",
  color: INK,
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
  const rows: Array<{ label: string; value: string }> = [
    { label: "Restaurant", value: factText(facts.restaurant) },
    { label: "Price", value: priceLabel(facts.price, facts.quantity) },
    { label: "Diet", value: dietLabel(facts.diet) },
    { label: "ETA", value: etaLabel(facts) },
  ];

  return (
    <article
      className="genie-dish-card"
      style={{
        display: "grid",
        gap: "1rem",
        padding: "1.15rem 1.15rem 1.2rem",
        borderRadius: "1.35rem",
        background: IVORY,
        color: INK,
        border: "1px solid rgb(244 239 230 / 18%)",
        boxShadow: "0 18px 40px rgb(0 0 0 / 28%)",
        fontFamily: SANS,
      }}
    >
      <div>
        <p
          style={{
            margin: 0,
            fontFamily: SANS,
            fontSize: "0.72rem",
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            fontWeight: 500,
            color: MUTED,
          }}
        >
          Chosen dish
        </p>
        <h2
          style={{
            margin: "0.35rem 0 0",
            fontFamily: DISPLAY,
            fontSize: "1.55rem",
            lineHeight: 1.15,
            fontWeight: 560,
            letterSpacing: "-0.02em",
            color: INK,
          }}
        >
          {factText(facts.name)}
        </h2>
      </div>
      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "0.85rem 1rem",
          margin: 0,
        }}
      >
        {rows.map((row) => (
          <div key={row.label}>
            <dt style={rowLabel}>{row.label}</dt>
            <dd style={rowValue}>{row.value}</dd>
          </div>
        ))}
      </dl>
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
            border: "1px solid rgb(36 28 23 / 16%)",
            color: INK,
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
          background: SAFFRON,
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
