"use client";

import { useEffect, useRef, useState } from "react";
import { Rupee } from "@/components/genie/dish-meta";
import type { CartItem, MapProofState, PreviewState } from "@/components/genie/types";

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

function DishRow({
  item,
  restaurant,
}: {
  item: CartItem;
  restaurant?: string;
}) {
  return (
    <li
      className="grid gap-3 overflow-hidden rounded-[1.25rem] p-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]"
      style={{ background: CARD, boxShadow: "0 10px 24px rgb(58 36 24 / 8%)" }}
    >
      <div className="overflow-hidden rounded-[1rem]">
        <FoodPhoto name={item.name} className="h-28 w-full sm:h-full sm:min-h-[7.5rem]" />
      </div>
      <div className="grid gap-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="m-0 text-xl font-bold leading-tight" style={{ color: BROWN }}>
              {item.quantity} × {item.name}
            </p>
            <p className="m-0 mt-1 text-sm" style={{ color: TERRACOTTA }}>
              {item.restaurant_name?.trim() || restaurant?.trim() || "Restaurant on the ticket"}
            </p>
          </div>
          <p className="m-0 text-xl font-bold" style={{ color: SAFFRON }}>
            <Rupee value={typeof item.price === "number" ? item.price * item.quantity : item.price} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-semibold"
            style={{ background: "#EFE4D4", color: BROWN }}
          >
            {dietLabel(item.veg_type)}
          </span>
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
      </div>
    </li>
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
  const headline = lookupOk ? "Expected delivery" : "Scored ETA";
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
              ? `Scored ETA ${fallbackEta} min stays until the pins and road lookup return.`
              : "ETA is still being scored."}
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
        <p className="m-0 text-sm">
          Map proof is not on this preview yet. The scored ETA stays until the pins and road lookup
          return.
        </p>
      )}
    </section>
  );
}

export function PreviewCard({
  preview,
  busy,
  highValueConfirmed,
  onHighValueChange,
  onYes,
  onDismiss,
  onRepreview,
}: {
  preview: PreviewState;
  busy?: boolean;
  highValueConfirmed: boolean;
  onHighValueChange: (value: boolean) => void;
  onYes: () => void;
  onDismiss: () => void;
  onRepreview: () => void;
}) {
  const highValue =
    Boolean(preview.high_value) || (typeof preview.total === "number" && preview.total > 2000);
  const hero = preview.items[0];
  const canPlace =
    !busy &&
    Boolean(preview.confirmation_id) &&
    preview.items.length > 0 &&
    (!highValue || highValueConfirmed);
  const yesRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = yesRef.current;
    if (!button) return;
    const nav = document.querySelector("nav.twiggy-nav-bar");
    const limit =
      nav instanceof HTMLElement && getComputedStyle(nav).display !== "none"
        ? nav.getBoundingClientRect().top
        : window.innerHeight;
    const box = button.getBoundingClientRect();
    if (box.bottom > limit - 8) {
      window.scrollBy({ top: box.bottom - limit + 16, left: 0 });
    }
  }, [preview.confirmation_id, preview.total]);

  return (
    <section
      className="relative z-20 grid gap-3 rounded-[1.75rem] p-3 sm:p-4"
      style={{ background: BROWN, color: CREAM, fontFamily: FONT, isolation: "isolate" }}
    >
      <div className="grid gap-4 rounded-[1.4rem] p-4 sm:p-5" style={{ background: CREAM, color: BROWN }}>
        <div>
          <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: SAFFRON }}>
            Confirm order
          </p>
          <h2 className="m-0 mt-1 text-3xl font-bold tracking-tight sm:text-4xl" style={{ color: BROWN }}>
            Preview before Yes
          </h2>
        </div>

        {preview.confirmation_id ? (
          <p className="m-0 text-sm">
            Confirmation <span className="font-mono font-semibold">{preview.confirmation_id}</span>
          </p>
        ) : highValue ? (
          <p className="m-0 text-sm">
            Confirm the high-value total, then preview again to receive a confirmation id.
          </p>
        ) : (
          <p className="m-0 text-sm">A confirmation id is still needed before Yes can place this order.</p>
        )}

        {preview.items.length === 0 ? (
          <p className="m-0 rounded-[1.25rem] p-4 text-sm" style={{ background: CARD }}>
            This preview has no dishes. Change the order, fill the cart, and preview again.
          </p>
        ) : (
          <>
            <figure className="relative m-0 overflow-hidden rounded-[1.35rem]">
              <FoodPhoto
                key={hero.id}
                name={hero.name}
                className="preview-hero-photo h-[148px] w-full sm:h-[168px] md:h-[188px]"
              />
              <figcaption
                className="absolute inset-x-0 bottom-0 grid gap-1 px-4 py-3"
                style={{
                  background: "linear-gradient(180deg, transparent, rgb(58 36 24 / 92%))",
                  color: CREAM,
                }}
              >
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: MUTED_SAFFRON }}>
                  {hero.restaurant_name?.trim() || preview.restaurant_name?.trim() || "Kitchen ticket"}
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
            <ul className="preview-dish-list m-0 grid list-none gap-3 p-0">
              {preview.items.map((item) => (
                <DishRow key={item.id} item={item} restaurant={preview.restaurant_name} />
              ))}
            </ul>
          </>
        )}

        <div className="flex items-end justify-between gap-3">
          <span className="text-sm font-semibold uppercase tracking-[0.12em]" style={{ color: TERRACOTTA }}>
            Cart total
          </span>
          <strong className="text-4xl font-bold tracking-tight" style={{ color: BROWN }}>
            <Rupee value={preview.total} />
          </strong>
        </div>

        <p className="m-0 text-base font-semibold" style={{ color: BROWN }}>
          This order is placed only after Yes.
        </p>

        {highValue ? (
          <label
            className="flex min-h-11 items-center gap-3 rounded-[1rem] px-3 py-2 text-sm"
            style={{ color: BROWN, background: CARD }}
          >
            <input
              type="checkbox"
              checked={highValueConfirmed}
              onChange={(event) => onHighValueChange(event.target.checked)}
              className="size-11 min-h-11 min-w-11 shrink-0"
              style={{ accentColor: SAFFRON, width: 44, height: 44 }}
            />
            <span>This order is above ₹2000. I confirm this total once more before Yes.</span>
          </label>
        ) : null}

        <div className="grid gap-2">
          {highValue && !preview.confirmation_id ? (
            <button
              type="button"
              onClick={onRepreview}
              disabled={busy || !highValueConfirmed}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full px-4 text-base font-bold disabled:opacity-50"
              style={{ background: MUTED_SAFFRON, color: BROWN }}
            >
              Preview again
            </button>
          ) : null}
          <button
            ref={yesRef}
            type="button"
            onClick={onYes}
            disabled={!canPlace}
            className="inline-flex min-h-14 w-full items-center justify-center rounded-full px-4 text-lg font-bold disabled:opacity-50"
            style={{ background: SAFFRON, color: CREAM }}
          >
            Yes, place order
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full px-4 text-base font-semibold"
            style={{ background: "transparent", color: BROWN, border: `1px solid ${TERRACOTTA}` }}
          >
            Change order
          </button>
        </div>

        {preview.items.length > 0 ? (
          <EtaTicket proof={preview.map_proof} fallbackEta={preview.eta} />
        ) : null}
      </div>
    </section>
  );
}
