"use client";

import { useEffect, useState } from "react";
import { AuthPanel } from "@/components/genie/auth-panel";
import type { UserProfile } from "@/components/genie/types";

const CITY_PINS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
  Pune: { lat: 18.51159, lng: 73.87447 },
};

const TRACKING_STEPS = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for delivery",
  "Delivered",
] as const;

type KitchenFact = {
  id: string;
  name: string;
  city: string;
  cuisine?: string;
  eta?: number;
  lat?: number;
  lng?: number;
  isOpen?: boolean;
};

type TrackingState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error"; message: string }
  | { status: "ready"; kitchen: KitchenFact };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseKitchens(body: unknown): KitchenFact[] {
  const rec = asRecord(body);
  const rows = Array.isArray(body)
    ? body
    : Array.isArray(rec?.restaurants)
      ? rec.restaurants
      : [];
  return rows.flatMap((row) => {
    const item = asRecord(row);
    const id = asString(item?.id);
    const name = asString(item?.name);
    const city = asString(item?.city);
    if (!item || !id || !name || !city) return [];
    return [
      {
        id,
        name,
        city,
        cuisine: asString(item.cuisine),
        eta: asNumber(item.eta) ?? asNumber(item.eta_minutes),
        lat: asNumber(item.lat),
        lng: asNumber(item.lng),
        isOpen: typeof item.is_open === "boolean" ? item.is_open : undefined,
      },
    ];
  });
}

function projectPin(
  pin: { lat: number; lng: number },
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number },
) {
  const latSpan = Math.max(0.02, bounds.maxLat - bounds.minLat);
  const lngSpan = Math.max(0.02, bounds.maxLng - bounds.minLng);
  return {
    x: 28 + ((pin.lng - bounds.minLng) / lngSpan) * 184,
    y: 108 - ((pin.lat - bounds.minLat) / latSpan) * 76,
  };
}

function TrackingPreview() {
  const [state, setState] = useState<TrackingState>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/restaurants?city=Bengaluru", {
          credentials: "include",
        });
        if (!response.ok) {
          throw new Error(`GET /api/restaurants failed (${response.status})`);
        }
        const kitchens = parseKitchens(await response.json());
        if (cancelled) return;
        if (kitchens.length === 0) {
          setState({ status: "empty" });
          return;
        }
        const kitchen =
          kitchens.find((item) => item.isOpen !== false && item.eta != null) ??
          kitchens.find((item) => item.eta != null) ??
          kitchens[0];
        setState({ status: "ready", kitchen });
      } catch (error) {
        if (cancelled) return;
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Kitchen facts could not be loaded.",
        });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const kitchen = state.status === "ready" ? state.kitchen : null;
  const cityPin = kitchen ? CITY_PINS[kitchen.city] : undefined;
  const kitchenPin =
    kitchen?.lat != null && kitchen.lng != null
      ? { lat: kitchen.lat, lng: kitchen.lng }
      : null;
  const bounds =
    kitchenPin && cityPin
      ? {
          minLat: Math.min(kitchenPin.lat, cityPin.lat),
          maxLat: Math.max(kitchenPin.lat, cityPin.lat),
          minLng: Math.min(kitchenPin.lng, cityPin.lng),
          maxLng: Math.max(kitchenPin.lng, cityPin.lng),
        }
      : null;
  const from = kitchenPin && bounds ? projectPin(kitchenPin, bounds) : null;
  const to = cityPin && bounds ? projectPin(cityPin, bounds) : null;

  return (
    <aside className="twiggy-entry-track" aria-live="polite">
      <p className="twiggy-kicker">Tracking preview</p>
      {state.status === "loading" ? (
        <p className="twiggy-entry-track-status" role="status">
          Loading kitchen facts from the catalogue…
        </p>
      ) : null}
      {state.status === "empty" ? (
        <p className="twiggy-entry-track-status" role="status">
          No kitchens are listed for Bengaluru yet. You can still log in and browse later.
        </p>
      ) : null}
      {state.status === "error" ? (
        <div className="twiggy-alert grid gap-2 px-3 py-2" role="alert">
          <p className="text-sm">{state.message} Login still works.</p>
          <button
            type="button"
            className="twiggy-entry-retry"
            onClick={() => {
              setState({ status: "loading" });
              setReloadKey((value) => value + 1);
            }}
          >
            Retry kitchen facts
          </button>
        </div>
      ) : null}
      {kitchen ? (
        <>
          <div className="twiggy-entry-track-head">
            <h2>{kitchen.name}</h2>
            <p>
              {kitchen.city}
              {kitchen.cuisine ? ` · ${kitchen.cuisine}` : ""}
              {kitchen.isOpen === false ? " · closed now" : kitchen.isOpen ? " · open" : ""}
            </p>
          </div>
          {from && to ? (
            <svg
              className="twiggy-entry-map"
              viewBox="0 0 240 140"
              role="img"
              aria-label={`Straight line from ${kitchen.name} to the ${kitchen.city} city pin`}
            >
              <rect x="0" y="0" width="240" height="140" rx="18" />
              <path className="twiggy-entry-map-grid" d="M20 36 H220 M20 70 H220 M20 104 H220 M60 16 V124 M120 16 V124 M180 16 V124" />
              <path className="twiggy-entry-map-route" d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} />
              <circle cx={from.x} cy={from.y} r="7" />
              <circle cx={to.x} cy={to.y} r="7" className="twiggy-entry-map-end" />
            </svg>
          ) : (
            <p className="twiggy-entry-track-status" role="status">
              Kitchen coordinates are missing, so the map line stays hidden.
            </p>
          )}
          <div className="twiggy-entry-eta">
            <p className="twiggy-entry-eta-kicker">Catalogue arriving time</p>
            {typeof kitchen.eta === "number" ? (
              <p className="twiggy-entry-eta-value">
                {kitchen.eta}
                <span> min</span>
              </p>
            ) : (
              <p className="twiggy-entry-eta-value twiggy-entry-eta-missing">Not listed</p>
            )}
            <p className="twiggy-entry-eta-note">
              To the {kitchen.city} city pin. Catalogue distance, not live traffic.
            </p>
          </div>
          <ol className="twiggy-entry-steps">
            {TRACKING_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="twiggy-entry-track-note">
            These are the real order steps. Nothing is on the way until you place an order.
          </p>
        </>
      ) : null}
    </aside>
  );
}

export function EntryScreen({
  onAuthed,
}: {
  onAuthed: (user: UserProfile) => void;
}) {
  const [photoSrc, setPhotoSrc] = useState("/food/table.jpg");
  const [photoState, setPhotoState] = useState<"loading" | "ready" | "fallback" | "failed">(
    "loading",
  );

  return (
    <section className="twiggy-entry" data-photo={photoState}>
      <div className="twiggy-entry-hero">
        <figure className="twiggy-entry-photo">
          {photoState === "failed" ? (
            <p className="twiggy-entry-photo-status" role="status">
              The food photo could not load. You can still log in.
            </p>
          ) : (
            <>
              {photoState === "loading" ? (
                <p className="twiggy-entry-photo-status" role="status">
                  Loading the table photo…
                </p>
              ) : null}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoSrc}
                alt="A wooden table with rice, curry, and warm light"
                onLoad={() =>
                  setPhotoState(photoSrc === "/food/table.jpg" ? "ready" : "fallback")
                }
                onError={() => {
                  if (photoSrc !== "/food/dosa.jpg") {
                    setPhotoSrc("/food/dosa.jpg");
                    setPhotoState("loading");
                    return;
                  }
                  setPhotoState("failed");
                }}
              />
            </>
          )}
          {photoState === "fallback" ? (
            <figcaption className="twiggy-entry-photo-status">
              Table photo unavailable. Showing dosa instead.
            </figcaption>
          ) : null}
        </figure>
        <div className="twiggy-entry-invite">
          <p className="twiggy-kicker">Twiggy Genie</p>
          <h1>Dinner at the table, confirmed with Yes.</h1>
          <p>Log in to browse kitchens, ask Genie, and place an order only after you confirm.</p>
        </div>
      </div>
      <AuthPanel onAuthed={onAuthed} />
      <TrackingPreview />
    </section>
  );
}
