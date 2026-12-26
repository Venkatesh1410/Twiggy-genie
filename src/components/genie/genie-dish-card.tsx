"use client";

import type { Ref } from "react";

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
};

function factText(value: string | null | undefined) {
  return value && value.trim() ? value : "unavailable";
}

function minutesText(value: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `${value} min` : "unavailable";
}

function dietLabel(diet: string | null) {
  if (!diet) return "unavailable";
  if (diet === "veg") return "Veg";
  if (diet === "egg") return "Egg";
  if (diet === "nonveg") return "Non-veg";
  if (diet === "jain") return "Jain";
  return diet;
}

function allergenLabel(allergens: string[] | null) {
  if (allergens == null) return "unavailable";
  if (allergens.length === 0) return "No listed allergens";
  return allergens.map((item) => item.replaceAll("_", " ")).join(", ");
}

function priceLabel(price: number | null, quantity: number | null) {
  if (typeof price !== "number" || !Number.isFinite(price)) return "unavailable";
  if (typeof quantity === "number" && quantity > 1) {
    return `₹${price} · qty ${quantity}`;
  }
  return `₹${price}`;
}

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
    { label: "Allergens", value: allergenLabel(facts.allergens) },
    { label: "Kitchen time", value: minutesText(facts.kitchenMinutes) },
    { label: "Road time", value: minutesText(facts.roadMinutes) },
    { label: "Expected delivery", value: minutesText(facts.expectedDeliveryMinutes) },
  ];

  return (
    <article
      className="genie-dish-card"
      style={{
        display: "grid",
        gap: "0.9rem",
        padding: "1.05rem 1.1rem 1.15rem",
        borderRadius: "1.45rem",
        background: "#F6EFE4",
        color: "#3A2418",
        border: "1px solid rgb(227 106 44 / 28%)",
        boxShadow: "0 16px 36px rgb(58 36 24 / 16%)",
        backdropFilter: "blur(10px)",
        fontFamily: '"Plus Jakarta Sans", var(--font-plus-jakarta), ui-sans-serif, sans-serif',
      }}
    >
      <div>
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            fontWeight: 600,
            color: "#C4512A",
          }}
        >
          For the table
        </p>
        <h2
          style={{
            margin: "0.28rem 0 0",
            fontSize: "1.4rem",
            lineHeight: 1.2,
            fontWeight: 700,
            color: "#3A2418",
          }}
        >
          {factText(facts.name)}
        </h2>
      </div>
      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "0.7rem 0.9rem",
          margin: 0,
        }}
      >
        {rows.map((row) => (
          <div key={row.label}>
            <dt
              style={{
                fontSize: "0.72rem",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#C4512A",
                fontWeight: 600,
              }}
            >
              {row.label}
            </dt>
            <dd
              style={{
                margin: "0.15rem 0 0",
                fontSize: "0.98rem",
                color: "#3A2418",
                overflowWrap: "anywhere",
              }}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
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
          background: "#E36A2C",
          color: "#F6EFE4",
          fontFamily: "inherit",
          fontSize: "1.05rem",
          fontWeight: 700,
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
