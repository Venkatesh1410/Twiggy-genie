import type { Restaurant, UserProfile } from "./types";

/**
 * Delivery ETA
 * - haversine km from restaurant lat/lng to user pin
 * - travel_minutes = max(8, round(km / 22 * 60))
 * - eta_minutes = prep_minutes + travel_minutes
 * If the user has a city and no pin, use the city default = mean lat/lng of that city's restaurants:
 *   Bengaluru 12.96801,77.58710
 *   Mumbai 19.05897,72.87822
 *   Delhi 28.62248,77.21457
 *   Hyderabad 17.38923,78.48036
 *   Chennai 13.06893,80.27467
 *   Pune 18.51159,73.87447
 * A farther pin must increase ETA.
 */

export const CITY_PINS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
  Pune: { lat: 18.51159, lng: 73.87447 },
};

const CITY_ALIASES: Record<string, string> = {
  bengaluru: "Bengaluru",
  bangalore: "Bengaluru",
  mumbai: "Mumbai",
  delhi: "Delhi",
  hyderabad: "Hyderabad",
  chennai: "Chennai",
  pune: "Pune",
};

export function canonicalCity(city: string | null | undefined): string | null {
  if (city == null) return null;
  const trimmed = city.trim();
  if (!trimmed) return null;
  return CITY_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

export function cityDefaultPin(
  city: string | null | undefined,
): { lat: number; lng: number } | null {
  const canonical = canonicalCity(city);
  if (!canonical) return null;
  return CITY_PINS[canonical] ?? null;
}

export function sameCity(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const a = canonicalCity(left);
  const b = canonicalCity(right);
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

const EARTH_KM = 6371;
const CITY_SPEED_KMH = 22;
const MIN_TRAVEL_MINUTES = 8;

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function travelMinutes(km: number): number {
  return Math.max(MIN_TRAVEL_MINUTES, Math.round((km / CITY_SPEED_KMH) * 60));
}

export function resolveUserPin(
  user: Pick<UserProfile, "lat" | "lng" | "city"> | null | undefined,
): { lat: number; lng: number } | null {
  if (user?.lat != null && user?.lng != null && Number.isFinite(user.lat) && Number.isFinite(user.lng)) {
    return { lat: user.lat, lng: user.lng };
  }
  return cityDefaultPin(user?.city);
}

export function etaMinutes(
  restaurant: Pick<Restaurant, "lat" | "lng">,
  pin: { lat: number; lng: number } | null,
  prepMinutes: number,
): number | null {
  if (!pin) return null;
  const km = haversineKm(restaurant.lat, restaurant.lng, pin.lat, pin.lng);
  return prepMinutes + travelMinutes(km);
}

export function restaurantEtaMinutes(
  restaurant: Pick<Restaurant, "lat" | "lng">,
  user: Pick<UserProfile, "lat" | "lng" | "city"> | null | undefined,
  prepMinutes = 15,
): number | null {
  return etaMinutes(restaurant, resolveUserPin(user), prepMinutes);
}
