export type MapPin = { lat: number; lng: number };

export type MapProof = {
  restaurant_id: string;
  restaurant_pin: MapPin;
  user_pin: MapPin;
  road_km: number | null;
  road_minutes: number | null;
  prep_minutes: number;
  scored_eta_minutes: number;
  expected_delivery_minutes: number;
  osm_proof_url: string | null;
  road_lookup_available: boolean;
  road_source: string;
};

export function roundPin(pin: MapPin): MapPin {
  return {
    lat: Math.round(pin.lat * 1e5) / 1e5,
    lng: Math.round(pin.lng * 1e5) / 1e5,
  };
}

export function osmProofUrl(from: MapPin, to: MapPin): string {
  const route = `${from.lat},${from.lng};${to.lat},${to.lng}`;
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(route)}`;
}

export function formatDeliveryProof(proof: MapProof | null | undefined): string {
  if (!proof) return "";
  if (proof.road_lookup_available && proof.road_km != null && proof.road_minutes != null) {
    return [
      `Kitchen ${proof.prep_minutes} min.`,
      `Road ${proof.road_km} km, ${proof.road_minutes} min from OpenRouteService on OpenStreetMap roads, not live traffic.`,
      `Expected delivery ${proof.expected_delivery_minutes} min.`,
      `Scored ETA ${proof.scored_eta_minutes} min.`,
    ].join(" ");
  }
  return [
    `Kitchen ${proof.prep_minutes} min.`,
    "Road lookup was unavailable.",
    `Expected delivery uses scored ETA ${proof.scored_eta_minutes} min.`,
  ].join(" ");
}

export function asMapProof(value: unknown): MapProof | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const rec = value as Record<string, unknown>;
  const restaurantPin = asPin(rec.restaurant_pin);
  const userPin = asPin(rec.user_pin);
  if (typeof rec.restaurant_id !== "string" || !restaurantPin || !userPin) return null;
  if (typeof rec.prep_minutes !== "number" || typeof rec.scored_eta_minutes !== "number") return null;
  return {
    restaurant_id: rec.restaurant_id,
    restaurant_pin: restaurantPin,
    user_pin: userPin,
    road_km: typeof rec.road_km === "number" ? rec.road_km : null,
    road_minutes: typeof rec.road_minutes === "number" ? rec.road_minutes : null,
    prep_minutes: rec.prep_minutes,
    scored_eta_minutes: rec.scored_eta_minutes,
    expected_delivery_minutes:
      typeof rec.expected_delivery_minutes === "number"
        ? rec.expected_delivery_minutes
        : rec.scored_eta_minutes,
    osm_proof_url: typeof rec.osm_proof_url === "string" ? rec.osm_proof_url : null,
    road_lookup_available: rec.road_lookup_available === true,
    road_source:
      typeof rec.road_source === "string"
        ? rec.road_source
        : "OpenRouteService on OpenStreetMap roads",
  };
}

function asPin(value: unknown): MapPin | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const rec = value as Record<string, unknown>;
  if (typeof rec.lat !== "number" || typeof rec.lng !== "number") return null;
  if (!Number.isFinite(rec.lat) || !Number.isFinite(rec.lng)) return null;
  return { lat: rec.lat, lng: rec.lng };
}
