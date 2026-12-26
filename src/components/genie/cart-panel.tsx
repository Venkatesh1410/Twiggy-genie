"use client";

import { useState } from "react";
import { Rupee } from "@/components/genie/dish-meta";
import type { CartItem, CartState, MapProofState } from "@/components/genie/types";

const BROWN = "#3A2418";
const CREAM = "#F6EFE4";
const SAFFRON = "#E36A2C";
const TERRACOTTA = "#C4512A";
const MUTED_SAFFRON = "#E08A3C";
const FONT = 'var(--font-plus-jakarta), "Plus Jakarta Sans", ui-sans-serif, sans-serif';
const CARD = "#FFF9F1";

function dietLabel(vegType?: string) {
  if (vegType === "veg") return "Veg";
  if (vegType === "egg") return "Egg";
  if (vegType === "nonveg") return "Non-veg";
  return "Diet n/a";
}

function allergenLabel(allergens?: string[]) {
  if (!allergens || allergens.length === 0) return "No listed allergens";
  return allergens.map((item) => item.replace("_", " ")).join(", ");
}

function photoFor(name?: string) {
  const value = (name ?? "").toLowerCase();
  if (/\b(dosa|idli|uttapam|upma|sambar)\b/.test(value)) return "/food/dosa.jpg";
  if (value.includes("biryani")) return "/food/biryani.jpg";
  if (/(pani puri|bhel|pav bhaji|vada pav|dabeli|chaat|kathi)/.test(value)) return "/food/street.jpg";
  if (/(curry|masala|paneer|dal|korma|tikka|butter|gravy|chicken|mutton)/.test(value)) {
    return "/food/curry.jpg";
  }
  return "/food/table.jpg";
}

function roadLookupOk(proof?: MapProofState | null) {
  return Boolean(
    proof?.road_lookup_available && proof.road_km != null && proof.road_minutes != null,
  );
}

function FoodPhoto({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const primary = photoFor(name);
  const chain = [primary, "/food/table.jpg", "/food/curry.jpg"].filter(
    (src, index, list) => list.indexOf(src) === index,
  );
  const [index, setIndex] = useState(0);
  const failed = index >= chain.length;

  return (
    <div className={className} style={{ overflow: "hidden", background: failed ? `linear-gradient(160deg, ${SAFFRON}, ${TERRACOTTA})` : CREAM }}>
      {failed ? (
        <div
          role="img"
          aria-label={name}
          style={{
            display: "grid",
            placeItems: "center",
            width: "100%",
            height: "100%",
            color: CREAM,
            fontWeight: 700,
            padding: "1rem",
            textAlign: "center",
          }}
        >
          {name}
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={chain[index]}
          alt={name}
          onError={() => setIndex((current) => current + 1)}
          style={{ objectFit: "cover", display: "block", width: "100%", height: "100%" }}
        />
      )}
    </div>
  );
}

function DietChip({ vegType }: { vegType?: string }) {
  return (
    <span
      className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-semibold"
      style={{ background: "#EFE4D4", color: BROWN }}
    >
      {dietLabel(vegType)}
    </span>
  );
}

function EtaTicket({
  proof,
  fallbackEta,
}: {
  proof?: MapProofState | null;
  fallbackEta?: number;
}) {
  const lookupOk = roadLookupOk(proof);
  const kitchen =
    proof && typeof proof.prep_minutes === "number" ? `${proof.prep_minutes} min` : "Not on this ticket yet";
  const scored =
    proof && typeof proof.scored_eta_minutes === "number"
      ? proof.scored_eta_minutes
      : typeof fallbackEta === "number"
        ? fallbackEta
        : null;
  const expected =
    proof && typeof proof.expected_delivery_minutes === "number"
      ? proof.expected_delivery_minutes
      : scored;
  const headline = lookupOk
    ? "Expected delivery"
    : proof
      ? "Scored ETA"
      : typeof fallbackEta === "number"
        ? "Scored ETA"
        : "ETA";
  const minutes = lookupOk ? expected : scored;

  return (
    <section
      className="grid gap-3 rounded-[1.25rem] p-4"
      style={{ background: CARD, color: BROWN, boxShadow: "0 10px 24px rgb(58 36 24 / 8%)" }}
      aria-label="Delivery ticket"
    >
      <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: TERRACOTTA }}>
        {headline}
      </p>
      <p className="m-0 text-5xl font-bold leading-none tracking-tight" style={{ color: BROWN }}>
        {typeof minutes === "number" ? `${minutes} min` : "Scoring"}
      </p>
      <p className="m-0 text-sm" style={{ color: TERRACOTTA }}>
        {lookupOk
          ? "Kitchen time and road time are on this ticket."
          : proof
            ? "The road lookup was unavailable. The scored ETA stays on this ticket."
            : typeof fallbackEta === "number"
              ? `Scored ETA ${fallbackEta} min stays until the pins return.`
              : "ETA is still being scored for this cart."}
      </p>
      <dl className="m-0 grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: TERRACOTTA }}>
            Kitchen time
          </dt>
          <dd className="m-0 mt-1 text-base font-semibold">{kitchen}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: TERRACOTTA }}>
            Road time
          </dt>
          <dd className="m-0 mt-1 text-base font-semibold">
            {lookupOk ? `${proof?.road_minutes} min` : proof ? "Unavailable" : "Waiting on the map"}
          </dd>
        </div>
      </dl>
      {proof ? (
        <div className="grid gap-2 rounded-[1rem] p-3" style={{ background: "#EFE4D4" }}>
          <p className="m-0 text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: SAFFRON }}>
            Map proof
          </p>
          <p className="m-0 text-sm">
            Restaurant pin {proof.restaurant_id}: {proof.restaurant_pin.lat.toFixed(5)},{" "}
            {proof.restaurant_pin.lng.toFixed(5)}
          </p>
          <p className="m-0 text-sm">
            User pin: {proof.user_pin.lat.toFixed(5)}, {proof.user_pin.lng.toFixed(5)}
          </p>
          {lookupOk ? (
            <p className="m-0 text-sm">
              Road time comes from {proof.road_source || "OpenRouteService on OpenStreetMap roads"}. This
              is not live traffic.
            </p>
          ) : (
            <p className="m-0 text-sm">
              The road lookup was unavailable. The scored ETA of {proof.scored_eta_minutes} min stays on
              this ticket.
            </p>
          )}
          {proof.osm_proof_url ? (
            <a
              href={proof.osm_proof_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4"
              style={{ color: TERRACOTTA }}
            >
              OpenStreetMap proof
            </a>
          ) : (
            <p className="m-0 text-sm">OpenStreetMap proof link is not available for these pins.</p>
          )}
        </div>
      ) : (
        <p className="m-0 text-sm">Map proof is not on this ticket yet.</p>
      )}
    </section>
  );
}

export function CartPanel({
  cart,
  error,
  stale,
  loading,
  busy,
  refused,
  onRefresh,
  onQuantity,
  onRemove,
  onPreview,
}: {
  cart: CartState;
  error?: string | null;
  stale?: boolean;
  loading?: boolean;
  busy?: boolean;
  refused?: boolean;
  onRefresh: () => void;
  onQuantity: (item: CartItem, quantity: number) => void;
  onRemove: (item: CartItem) => void;
  onPreview: () => void;
}) {
  const total =
    cart.total ??
    cart.items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  const hero = cart.items[0];

  return (
    <section
      className="relative z-20 grid gap-3 rounded-[1.75rem] p-3 sm:p-4"
      style={{ background: BROWN, color: CREAM, fontFamily: FONT, isolation: "isolate" }}
    >
      <div
        className={`grid gap-4 rounded-[1.4rem] p-4 sm:p-5 ${stale ? "opacity-70" : ""}`}
        style={{ background: CREAM, color: BROWN }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: SAFFRON }}>
              Cart
            </p>
            <h2 className="m-0 mt-1 text-3xl font-bold tracking-tight sm:text-4xl" style={{ color: BROWN }}>
              Your order
            </h2>
            <p className="m-0 mt-1 text-sm" style={{ color: TERRACOTTA }}>
              Real dishes, quantities, and the rupee total stay on this ticket.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-4 text-sm font-semibold"
            style={{ background: CARD, color: BROWN, border: `1px solid ${MUTED_SAFFRON}` }}
          >
            Refresh
          </button>
        </div>

        {error ? (
          <div
            className="grid gap-2 rounded-[1rem] px-3 py-3 text-sm"
            role="alert"
            style={{ background: "#F3D7C8", color: BROWN }}
          >
            <p className="m-0">{error} This cart is not current. Retry to load it again.</p>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold"
              style={{ background: SAFFRON, color: CREAM }}
            >
              Retry
            </button>
          </div>
        ) : null}

        {stale ? (
          <p className="m-0 rounded-[1rem] px-3 py-3 text-sm" role="status" style={{ background: "#F3D7C8" }}>
            Stale cart. These items are hidden until Retry succeeds.
          </p>
        ) : null}

        {loading && !stale && cart.items.length === 0 && !error ? (
          <p className="m-0 text-sm" role="status">
            Loading the cart…
          </p>
        ) : stale ? null : cart.items.length === 0 ? (
          <div
            className="grid gap-2 rounded-[1.25rem] p-4"
            style={{ background: CARD }}
          >
            <p className="m-0 text-lg font-bold">The cart is empty</p>
            <p className="m-0 text-sm">
              {refused
                ? "Genie refused this request. The cart stayed empty. Ask for a dish that fits the saved profile, or update the profile."
                : "Ask Genie for dinner, or add a dish from the menu. Preview stays closed until a dish is in the cart."}
            </p>
          </div>
        ) : (
          <>
            <figure className="relative m-0 overflow-hidden rounded-[1.35rem]">
              <FoodPhoto
                key={hero.id}
                name={hero.name}
                className="h-[220px] w-full sm:h-[280px] md:h-[320px]"
              />
              <figcaption
                className="absolute inset-x-0 bottom-0 grid gap-1 px-4 py-3"
                style={{
                  background: "linear-gradient(180deg, transparent, rgb(58 36 24 / 92%))",
                  color: CREAM,
                }}
              >
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: MUTED_SAFFRON }}>
                  {hero.restaurant_name?.trim() ? hero.restaurant_name : "Kitchen ticket"}
                </p>
                <div className="flex items-end justify-between gap-3">
                  <p className="m-0 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{hero.name}</p>
                  <p className="m-0 text-xl font-bold" style={{ color: MUTED_SAFFRON }}>
                    <Rupee
                      value={typeof hero.price === "number" ? hero.price * hero.quantity : hero.price}
                    />
                  </p>
                </div>
              </figcaption>
            </figure>

            <ul className="m-0 grid list-none gap-3 p-0">
              {cart.items.map((item) => (
                <li
                  key={item.id}
                  className="grid gap-3 overflow-hidden rounded-[1.25rem] p-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]"
                  style={{ background: CARD, boxShadow: "0 10px 24px rgb(58 36 24 / 8%)" }}
                >
                  <div className="overflow-hidden rounded-[1rem]">
                    <FoodPhoto name={item.name} className="h-28 w-full sm:h-full sm:min-h-[7.5rem]" />
                  </div>
                  <div className="grid gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="m-0 text-xl font-bold leading-tight" style={{ color: BROWN }}>
                          {item.name}
                        </p>
                        <p className="m-0 mt-1 text-sm" style={{ color: TERRACOTTA }}>
                          {item.restaurant_name?.trim() ? item.restaurant_name : "Restaurant on the ticket"}
                        </p>
                      </div>
                      <p className="m-0 text-xl font-bold" style={{ color: SAFFRON }}>
                        <Rupee
                          value={
                            typeof item.price === "number" ? item.price * item.quantity : item.price
                          }
                        />
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DietChip vegType={item.veg_type} />
                      <span
                        className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-semibold"
                        style={{ background: "#EFE4D4", color: BROWN }}
                      >
                        {allergenLabel(item.allergens)}
                      </span>
                      <span className="text-sm font-semibold">
                        <Rupee value={item.price} /> · qty {item.quantity}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onQuantity(item, Math.max(1, item.quantity - 1))}
                        disabled={busy || stale || item.quantity <= 1}
                        aria-label={`Decrease ${item.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg font-bold disabled:opacity-50"
                        style={{ background: CREAM, color: BROWN, border: `1px solid ${MUTED_SAFFRON}` }}
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center text-base font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onQuantity(item, item.quantity + 1)}
                        disabled={busy || stale}
                        aria-label={`Increase ${item.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg font-bold disabled:opacity-50"
                        style={{ background: SAFFRON, color: CREAM }}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(item)}
                        disabled={busy || stale}
                        className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold disabled:opacity-50"
                        style={{ background: "transparent", color: TERRACOTTA }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <EtaTicket proof={cart.map_proof} fallbackEta={cart.eta} />
          </>
        )}

        <div className="flex items-end justify-between gap-3 border-t pt-3" style={{ borderColor: MUTED_SAFFRON }}>
          <span className="text-sm font-semibold uppercase tracking-[0.12em]" style={{ color: TERRACOTTA }}>
            Cart total
          </span>
          <strong className="text-4xl font-bold tracking-tight" style={{ color: BROWN }}>
            {stale ? "—" : <Rupee value={total} />}
          </strong>
        </div>

        {stale ? (
          <p className="m-0 text-sm">
            Dish facts and map proof stay hidden while the cart is stale. Retry to load them again.
          </p>
        ) : loading && cart.items.length === 0 ? (
          <p className="m-0 text-sm" role="status">
            Dish facts load with the cart.
          </p>
        ) : cart.items.length === 0 ? (
          <p className="m-0 text-sm">A dish appears after it is added to the cart.</p>
        ) : null}

        <button
          type="button"
          onClick={onPreview}
          disabled={busy || stale || loading || cart.items.length === 0}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-full px-4 text-base font-bold disabled:opacity-50"
          style={{ background: SAFFRON, color: CREAM }}
        >
          {busy && cart.items.length > 0 ? "Preparing preview…" : "Preview order"}
        </button>
      </div>
    </section>
  );
}
