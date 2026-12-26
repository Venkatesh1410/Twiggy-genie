"use client";

import type { ReactNode } from "react";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
import { PlatedFood } from "@/components/genie/plated-food";
import type { MapProof } from "@/lib/map-proof-types";

function pinLabel(pin: { lat: number; lng: number }): string {
  return `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
}

export function DeliveryProof({
  proof,
  fallbackEta,
  compact = false,
}: {
  proof?: MapProof | null;
  fallbackEta?: number | null;
  compact?: boolean;
}) {
  if (!proof) {
    return (
      <section className="twiggy-map-proof" aria-label="Map proof">
        <p className="twiggy-map-proof-kicker">Map proof</p>
        <p className="text-xl font-bold tracking-tight text-white">Map proof is not on this ticket yet</p>
        <p className="text-sm text-muted-foreground">
          {typeof fallbackEta === "number"
            ? `Scored ETA ${fallbackEta} min stays until the restaurant pin, user pin, and road lookup return.`
            : "The restaurant pin, user pin, and road lookup will appear here once the kitchen ticket is ready."}
        </p>
      </section>
    );
  }

  const lookupOk =
    proof.road_lookup_available && proof.road_km != null && proof.road_minutes != null;

  return (
    <section className="twiggy-map-proof" aria-label="Map proof">
      <p className="twiggy-map-proof-kicker">Map proof</p>
      {compact ? null : (
        <p className="text-2xl font-bold tracking-tight text-white">
          Expected delivery {proof.expected_delivery_minutes} min
        </p>
      )}
      <dl className="twiggy-map-proof-grid">
        {compact ? null : (
          <>
            <div>
              <dt>Kitchen time</dt>
              <dd>{proof.prep_minutes} min</dd>
            </div>
            <div>
              <dt>Road km</dt>
              <dd>{lookupOk ? `${proof.road_km} km` : "Unavailable"}</dd>
            </div>
            <div>
              <dt>Road minutes</dt>
              <dd>{lookupOk ? `${proof.road_minutes} min` : "Unavailable"}</dd>
            </div>
            <div>
              <dt>Scored ETA</dt>
              <dd>{proof.scored_eta_minutes} min</dd>
            </div>
          </>
        )}
        <div>
          <dt>Restaurant pin</dt>
          <dd>
            {proof.restaurant_id}
            <span className="block text-xs text-muted-foreground">{pinLabel(proof.restaurant_pin)}</span>
          </dd>
        </div>
        <div>
          <dt>User pin</dt>
          <dd>{pinLabel(proof.user_pin)}</dd>
        </div>
      </dl>
      {lookupOk ? (
        <p className="text-sm text-muted-foreground">
          Road time comes from OpenRouteService on OpenStreetMap roads. This is not live traffic.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          The road lookup was unavailable. Scored ETA {proof.scored_eta_minutes} min stays on this
          card. This is not live traffic.
        </p>
      )}
      {proof.osm_proof_url ? (
        <a
          href={proof.osm_proof_url}
          target="_blank"
          rel="noreferrer"
          className="twiggy-map-proof-link"
        >
          OpenStreetMap proof
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">OpenStreetMap proof link is not available for these pins.</p>
      )}
    </section>
  );
}

export function DishCard({
  name,
  restaurant,
  price,
  quantity,
  vegType,
  allergens,
  proof,
  fallbackEta,
  children,
}: {
  name: string;
  restaurant?: string | null;
  price?: number;
  quantity?: number;
  vegType?: string;
  allergens?: string[];
  proof?: MapProof | null;
  fallbackEta?: number | null;
  children?: ReactNode;
}) {
  const kitchen =
    proof && typeof proof.prep_minutes === "number" ? `${proof.prep_minutes} min` : "Not on this ticket yet";
  const lookupOk = Boolean(
    proof?.road_lookup_available && proof.road_km != null && proof.road_minutes != null,
  );
  const scored =
    proof && typeof proof.scored_eta_minutes === "number"
      ? `${proof.scored_eta_minutes} min`
      : typeof fallbackEta === "number"
        ? `${fallbackEta} min`
        : "Still being scored";
  const expected =
    proof && typeof proof.expected_delivery_minutes === "number"
      ? `${proof.expected_delivery_minutes} min`
      : scored;

  return (
    <article className="twiggy-dish-card grid gap-3 border border-[#E0B15A]/25 p-3">
      <div className="grid gap-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
        <PlatedFood name={name} size="sm" />
        <div className="grid gap-2">
          <p className="twiggy-kicker">Dish card</p>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xl font-bold leading-tight tracking-tight text-white">
                {typeof quantity === "number" && quantity > 1 ? `${quantity} × ` : ""}
                {name}
              </p>
              <p className="text-sm text-muted-foreground">
                {restaurant?.trim() ? restaurant : "Restaurant on the ticket"}
              </p>
            </div>
            <p className="font-semibold text-white">
              <Rupee
                value={
                  typeof price === "number" && typeof quantity === "number" ? price * quantity : price
                }
              />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <VegMark vegType={vegType} />
            <AllergenChips allergens={allergens} />
          </div>
        </div>
      </div>
      <dl className="twiggy-map-proof-grid">
        <div>
          <dt>Price</dt>
          <dd>
            <Rupee value={price} />
            {typeof quantity === "number" ? ` · qty ${quantity}` : ""}
          </dd>
        </div>
        <div>
          <dt>Diet</dt>
          <dd>
            <VegMark vegType={vegType} />
          </dd>
        </div>
        <div>
          <dt>Allergens</dt>
          <dd>
            {allergens && allergens.length > 0
              ? allergens.map((item) => item.replace("_", " ")).join(", ")
              : "No listed allergens"}
          </dd>
        </div>
        <div>
          <dt>Kitchen time</dt>
          <dd>{kitchen}</dd>
        </div>
        <div>
          <dt>Road km</dt>
          <dd>{lookupOk ? `${proof?.road_km} km` : proof ? "Unavailable" : "Waiting on the map"}</dd>
        </div>
        <div>
          <dt>Road minutes</dt>
          <dd>{lookupOk ? `${proof?.road_minutes} min` : proof ? "Unavailable" : "Waiting on the map"}</dd>
        </div>
        <div>
          <dt>Expected delivery</dt>
          <dd>{expected}</dd>
        </div>
        <div>
          <dt>Scored ETA</dt>
          <dd>{scored}</dd>
        </div>
      </dl>
      {children}
      <DeliveryProof proof={proof} fallbackEta={fallbackEta} compact />
    </article>
  );
}
