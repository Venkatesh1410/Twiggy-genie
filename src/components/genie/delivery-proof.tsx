"use client";

import type { MapProof } from "@/lib/map-proof-types";

function pinLabel(pin: { lat: number; lng: number }): string {
  return `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
}

export function DeliveryProof({
  proof,
  fallbackEta,
}: {
  proof?: MapProof | null;
  fallbackEta?: number | null;
}) {
  if (!proof) {
    return (
      <section className="twiggy-map-proof" aria-label="Map proof">
        <p className="twiggy-map-proof-kicker">Map proof</p>
        <p className="font-heading text-xl leading-tight">Map proof is not on this ticket yet</p>
        <p className="text-sm">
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
      <p className="font-heading text-2xl leading-tight">
        Expected delivery {proof.expected_delivery_minutes} min
      </p>
      <dl className="twiggy-map-proof-grid">
        <div>
          <dt>Kitchen time</dt>
          <dd>{proof.prep_minutes} min</dd>
        </div>
        <div>
          <dt>Road distance</dt>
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
        <div>
          <dt>Restaurant pin</dt>
          <dd>
            {proof.restaurant_id}
            <span className="block text-xs">{pinLabel(proof.restaurant_pin)}</span>
          </dd>
        </div>
        <div>
          <dt>User pin</dt>
          <dd>{pinLabel(proof.user_pin)}</dd>
        </div>
      </dl>
      {lookupOk ? (
        <p className="text-sm">
          Road time comes from OpenRouteService on OpenStreetMap roads. This is not live traffic.
        </p>
      ) : (
        <p className="text-sm">
          The road lookup was unavailable. Expected delivery stays on the scored ETA of{" "}
          {proof.scored_eta_minutes} min.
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
        <p className="text-sm">OpenStreetMap proof link is not available for these pins.</p>
      )}
    </section>
  );
}
