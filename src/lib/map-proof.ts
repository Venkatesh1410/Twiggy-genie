import "server-only";

import {
  osmProofUrl,
  roundPin,
  type MapPin,
  type MapProof,
} from "./map-proof-types";

export type { MapPin, MapProof };
export { formatDeliveryProof, osmProofUrl, roundPin } from "./map-proof-types";

const ORS_DIRECTIONS_URL = "https://api.heigit.org/openrouteservice/v2/directions/driving-car";
const ROAD_SOURCE = "OpenRouteService on OpenStreetMap roads";
const LOOKUP_TIMEOUT_MS = 8000;

type RouteResult = { road_km: number; road_minutes: number };

const routeCache = new Map<string, RouteResult>();
const failCache = new Map<string, number>();
const inflight = new Map<string, Promise<RouteResult | null>>();
const FAIL_CACHE_TTL_MS = 60_000;

let fetchImpl: typeof fetch = fetch;

export function mapConfigured(): boolean {
  return Boolean(orsKey());
}

export function clearMapProofCache(): void {
  routeCache.clear();
  failCache.clear();
  inflight.clear();
}

export function setMapProofFetch(next: typeof fetch | null): void {
  fetchImpl = next ?? fetch;
}

export function mapProofCacheSize(): number {
  return routeCache.size + failCache.size;
}

function failedRecently(cacheKey: string): boolean {
  const until = failCache.get(cacheKey);
  if (until == null) return false;
  if (until <= Date.now()) {
    failCache.delete(cacheKey);
    return false;
  }
  return true;
}

function orsKey(): string | null {
  const key = process.env.ORS_API_KEY?.trim() ?? "";
  if (!key) return null;
  if (/\s/.test(key) || /[^\x21-\x7E]/.test(key)) return null;
  return key;
}

export function mapProofCacheKey(restaurantId: string, from: MapPin, to: MapPin): string {
  const start = roundPin(from);
  const end = roundPin(to);
  return `${restaurantId}:${start.lat},${start.lng}:${end.lat},${end.lng}`;
}

function unavailableProof(input: {
  restaurantId: string;
  restaurantPin: MapPin;
  userPin: MapPin;
  prepMinutes: number;
  scoredEtaMinutes: number;
}): MapProof {
  return {
    restaurant_id: input.restaurantId,
    restaurant_pin: input.restaurantPin,
    user_pin: input.userPin,
    road_km: null,
    road_minutes: null,
    prep_minutes: input.prepMinutes,
    scored_eta_minutes: input.scoredEtaMinutes,
    expected_delivery_minutes: input.scoredEtaMinutes,
    osm_proof_url: osmProofUrl(input.restaurantPin, input.userPin),
    road_lookup_available: false,
    road_source: ROAD_SOURCE,
  };
}

function successProof(
  input: {
    restaurantId: string;
    restaurantPin: MapPin;
    userPin: MapPin;
    prepMinutes: number;
    scoredEtaMinutes: number;
  },
  route: RouteResult,
): MapProof {
  return {
    restaurant_id: input.restaurantId,
    restaurant_pin: input.restaurantPin,
    user_pin: input.userPin,
    road_km: route.road_km,
    road_minutes: route.road_minutes,
    prep_minutes: input.prepMinutes,
    scored_eta_minutes: input.scoredEtaMinutes,
    expected_delivery_minutes: input.prepMinutes + route.road_minutes,
    osm_proof_url: osmProofUrl(input.restaurantPin, input.userPin),
    road_lookup_available: true,
    road_source: ROAD_SOURCE,
  };
}

async function fetchRoadRoute(from: MapPin, to: MapPin): Promise<RouteResult | null> {
  const key = orsKey();
  if (!key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const response = await fetchImpl(ORS_DIRECTIONS_URL, {
      method: "POST",
      headers: {
        Authorization: key,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        coordinates: [
          [from.lng, from.lat],
          [to.lng, to.lat],
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      routes?: Array<{ summary?: { distance?: number; duration?: number } }>;
    };
    const summary = body.routes?.[0]?.summary;
    const meters = Number(summary?.distance);
    const seconds = Number(summary?.duration);
    if (!Number.isFinite(meters) || !Number.isFinite(seconds) || meters < 0 || seconds < 0) {
      return null;
    }
    return {
      road_km: Math.round((meters / 1000) * 100) / 100,
      road_minutes: Math.max(1, Math.round(seconds / 60)),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupRoute(
  restaurantId: string,
  from: MapPin,
  to: MapPin,
): Promise<RouteResult | null> {
  const cacheKey = mapProofCacheKey(restaurantId, from, to);
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;
  if (failedRecently(cacheKey)) return null;

  const pending = inflight.get(cacheKey);
  if (pending) return pending;

  const request = fetchRoadRoute(from, to)
    .then((route) => {
      if (route) {
        routeCache.set(cacheKey, route);
        failCache.delete(cacheKey);
      } else {
        failCache.set(cacheKey, Date.now() + FAIL_CACHE_TTL_MS);
      }
      return route;
    })
    .finally(() => {
      inflight.delete(cacheKey);
    });
  inflight.set(cacheKey, request);
  return request;
}

export async function getMapProof(input: {
  restaurantId: string;
  restaurantPin: MapPin;
  userPin: MapPin | null;
  prepMinutes: number;
  scoredEtaMinutes: number | null;
}): Promise<MapProof | null> {
  if (!input.userPin || input.scoredEtaMinutes == null) return null;
  const restaurantPin = {
    lat: input.restaurantPin.lat,
    lng: input.restaurantPin.lng,
  };
  const userPin = { lat: input.userPin.lat, lng: input.userPin.lng };
  const base = {
    restaurantId: input.restaurantId,
    restaurantPin,
    userPin,
    prepMinutes: input.prepMinutes,
    scoredEtaMinutes: input.scoredEtaMinutes,
  };

  if (!orsKey()) return unavailableProof(base);

  const route = await lookupRoute(input.restaurantId, restaurantPin, userPin);
  if (!route) return unavailableProof(base);
  return successProof(base, route);
}
