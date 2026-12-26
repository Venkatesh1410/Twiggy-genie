"use client";

import type { MapProof } from "@/lib/map-proof-types";

function pinLabel(pin: { lat: number; lng: number }): string {
  return `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
}

export function DeliveryProof({ proof }: { proof?: MapProof | null }) {
  if (!proof) return null;

  const lookupOk =
    proof.road_lookup_available && proof.road_km != null && proof.road_minutes != null;

  return (
    <div className="grid gap-1.5 border-t border-[#A7793D]/25 pt-3 text-sm">
      <p className="font-heading text-xl leading-tight">
        Expected delivery {proof.expected_delivery_minutes} min
      </p>
      <p>
        Kitchen {proof.prep_minutes} min
        {lookupOk
          ? ` · Road ${proof.road_km} km · ${proof.road_minutes} min`
          : " · Road lookup was unavailable"}
      </p>
      <p className="text-xs text-muted-foreground">
        Scored ETA {proof.scored_eta_minutes} min uses prep plus the 22 km/h formula. Search, the
        30-minute check, and evals keep that scored number.
      </p>
      {lookupOk ? (
        <p className="text-xs text-muted-foreground">
          Road time comes from OpenRouteService on OpenStreetMap roads. This is not live traffic.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Expected delivery stays on the scored ETA until a road lookup succeeds.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {proof.restaurant_id} {pinLabel(proof.restaurant_pin)} → {pinLabel(proof.user_pin)}
      </p>
      {proof.osm_proof_url ? (
        <a
          href={proof.osm_proof_url}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-[#A7793D] underline underline-offset-2"
        >
          OpenStreetMap proof
        </a>
      ) : null}
    </div>
  );
}
