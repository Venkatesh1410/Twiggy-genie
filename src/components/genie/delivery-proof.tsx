"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
import { PlatedFood } from "@/components/genie/plated-food";
import type { MapPin, MapProof } from "@/lib/map-proof-types";

export const TRACKING_LOOK = {
  saffron: "#E36A2C",
  terracotta: "#C4512A",
  brown: "#3A2418",
  cream: "#F6EFE4",
  mutedSaffron: "#E08A3C",
  creamDeep: "#EFE4D4",
  brownSoft: "#6B4A38",
  mapLine: "#5A3A2A",
  mapStreet: "#4A3024",
} as const;

export const trackingFont =
  'var(--font-plus-jakarta), "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

export const trackingSurface: CSSProperties = {
  fontFamily: trackingFont,
  background: TRACKING_LOOK.cream,
  color: TRACKING_LOOK.brown,
  ["--foreground" as string]: TRACKING_LOOK.brown,
  ["--muted-foreground" as string]: TRACKING_LOOK.brownSoft,
  ["--card" as string]: TRACKING_LOOK.cream,
  ["--card-foreground" as string]: TRACKING_LOOK.brown,
  ["--background" as string]: TRACKING_LOOK.cream,
  ["--primary" as string]: TRACKING_LOOK.saffron,
  ["--primary-foreground" as string]: TRACKING_LOOK.cream,
  ["--border" as string]: "color-mix(in srgb, #E08A3C 42%, #F6EFE4)",
};

export function roadLookupOk(proof?: MapProof | null): boolean {
  return Boolean(
    proof?.road_lookup_available && proof.road_km != null && proof.road_minutes != null,
  );
}

export function deliveryEtaMinutes(
  proof?: MapProof | null,
  fallbackEta?: number | null,
): number | null {
  if (proof && roadLookupOk(proof) && typeof proof.prep_minutes === "number") {
    return proof.prep_minutes + (proof.road_minutes as number);
  }
  if (proof && typeof proof.scored_eta_minutes === "number") {
    return proof.scored_eta_minutes;
  }
  return typeof fallbackEta === "number" ? fallbackEta : null;
}

function pinLabel(pin: MapPin): string {
  return `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
}

function mercatorY(lat: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function routeBox(from: MapPin, to: MapPin) {
  const minLat = Math.min(from.lat, to.lat);
  const maxLat = Math.max(from.lat, to.lat);
  const minLng = Math.min(from.lng, to.lng);
  const maxLng = Math.max(from.lng, to.lng);
  const latSpan = Math.max(maxLat - minLat, 0.008);
  const lngSpan = Math.max(maxLng - minLng, 0.008);
  return {
    minLat: minLat - latSpan * 0.38,
    maxLat: maxLat + latSpan * 0.38,
    minLng: minLng - lngSpan * 0.38,
    maxLng: maxLng + lngSpan * 0.38,
  };
}

function projectPin(
  pin: MapPin,
  box: ReturnType<typeof routeBox>,
  width: number,
  height: number,
) {
  const padX = 54;
  const padY = 52;
  const x = padX + ((pin.lng - box.minLng) / (box.maxLng - box.minLng)) * (width - padX * 2);
  const top = mercatorY(box.maxLat);
  const bottom = mercatorY(box.minLat);
  const y = padY + ((top - mercatorY(pin.lat)) / (top - bottom || 1)) * (height - padY * 2);
  return { x, y };
}

function osmEmbedUrl(box: ReturnType<typeof routeBox>): string {
  const bbox = `${box.minLng},${box.minLat},${box.maxLng},${box.maxLat}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik`;
}

function RouteMap({
  proof,
  compact,
  dark,
}: {
  proof: MapProof;
  compact: boolean;
  dark: boolean;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapHeight = compact ? 188 : 320;
  const [size, setSize] = useState({ width: 360, height: mapHeight });
  const width = size.width;
  const height = size.height;
  const box = routeBox(proof.restaurant_pin, proof.user_pin);
  const restaurant = projectPin(proof.restaurant_pin, box, width, height);
  const user = projectPin(proof.user_pin, box, width, height);
  const midX = (restaurant.x + user.x) / 2;
  const midY = (restaurant.y + user.y) / 2 - 18;
  const lookupOk = roadLookupOk(proof);
  const distanceLabel = lookupOk ? `${proof.road_km} km` : "Road lookup unavailable";

  useEffect(() => {
    const node = mapRef.current;
    if (!node) return;
    const update = () => {
      const next = node.getBoundingClientRect();
      if (next.width > 0 && next.height > 0) {
        setSize({ width: next.width, height: next.height });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [mapHeight]);

  return (
    <div
      ref={mapRef}
      className="relative overflow-hidden rounded-[1.25rem]"
      style={{
        height: mapHeight,
        background: dark ? TRACKING_LOOK.brown : TRACKING_LOOK.creamDeep,
      }}
    >
      {dark ? (
        <iframe
          title="OpenStreetMap route from the restaurant pin to the user pin"
          src={osmEmbedUrl(box)}
          className="absolute inset-0 h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="relative z-10 block h-full w-full"
        role="img"
        aria-label={`Restaurant pin ${pinLabel(proof.restaurant_pin)}, user pin ${pinLabel(proof.user_pin)}, ${distanceLabel}`}
        style={{ pointerEvents: "none" }}
      >
        {dark ? (
          <rect width={width} height={height} fill="rgb(58 36 24 / 28%)" />
        ) : (
          <>
            <rect width={width} height={height} fill={TRACKING_LOOK.creamDeep} />
            {[36, 84, 132, 180, 228, 276, 324].map((x) => (
              <line key={`v-${x}`} x1={x} y1="0" x2={x} y2={height} stroke="#E4D3BE" strokeWidth="1" />
            ))}
            {[32, 72, 112, 152, 192, 232].map((y) => (
              <line key={`h-${y}`} x1="0" y1={y} x2={width} y2={y} stroke="#E4D3BE" strokeWidth="1" />
            ))}
          </>
        )}
        <path
          d={`M ${restaurant.x} ${restaurant.y} Q ${midX} ${midY} ${user.x} ${user.y}`}
          fill="none"
          stroke={TRACKING_LOOK.saffron}
          strokeWidth={compact ? 4 : 6}
          strokeLinecap="round"
        />
        <circle cx={restaurant.x} cy={restaurant.y} r={compact ? 11 : 14} fill={TRACKING_LOOK.saffron} />
        <circle cx={restaurant.x} cy={restaurant.y} r={compact ? 4 : 5} fill={TRACKING_LOOK.cream} />
        <circle cx={user.x} cy={user.y} r={compact ? 11 : 14} fill={TRACKING_LOOK.cream} stroke={TRACKING_LOOK.saffron} strokeWidth="3" />
        <circle cx={user.x} cy={user.y} r={compact ? 4 : 5} fill={TRACKING_LOOK.terracotta} />
        <rect
          x={Math.max(10, Math.min(width - 86, restaurant.x - 38))}
          y={Math.max(10, restaurant.y - 38)}
          width="76"
          height="18"
          rx="9"
          fill={TRACKING_LOOK.cream}
        />
        <text
          x={Math.max(48, Math.min(width - 48, restaurant.x))}
          y={Math.max(23, restaurant.y - 25)}
          textAnchor="middle"
          fill={TRACKING_LOOK.terracotta}
          fontSize="11"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="700"
        >
          Restaurant
        </text>
        <rect
          x={Math.max(10, Math.min(width - 46, user.x - 18))}
          y={Math.max(10, user.y - 38)}
          width="36"
          height="18"
          rx="9"
          fill={TRACKING_LOOK.cream}
        />
        <text
          x={Math.max(28, Math.min(width - 28, user.x))}
          y={Math.max(23, user.y - 25)}
          textAnchor="middle"
          fill={TRACKING_LOOK.saffron}
          fontSize="11"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="700"
        >
          You
        </text>
      </svg>
      <div
        className="absolute left-3 top-3 z-20 rounded-[0.9rem] px-3 py-2"
        style={{
          background: dark ? "rgb(58 36 24 / 88%)" : TRACKING_LOOK.cream,
          color: dark ? TRACKING_LOOK.cream : TRACKING_LOOK.brown,
          border: `1px solid ${TRACKING_LOOK.mutedSaffron}`,
        }}
      >
        <p className="m-0 text-base font-bold leading-none">{distanceLabel}</p>
        <p className="m-0 mt-1 text-xs" style={{ color: dark ? TRACKING_LOOK.mutedSaffron : TRACKING_LOOK.brownSoft }}>
          {lookupOk ? "Road distance" : "Scored ETA stays"}
        </p>
      </div>
    </div>
  );
}

export function DeliveryProof({
  proof,
  fallbackEta,
  compact = false,
  tone = "cream",
  showFacts = true,
}: {
  proof?: MapProof | null;
  fallbackEta?: number | null;
  compact?: boolean;
  tone?: "cream" | "map";
  showFacts?: boolean;
}) {
  const eta = deliveryEtaMinutes(proof, fallbackEta);
  const dark = tone === "map";

  if (!proof) {
    return (
      <section
        className="grid gap-2 rounded-[1.25rem] p-4"
        aria-label="Map proof"
        style={{
          ...trackingSurface,
          background: dark ? TRACKING_LOOK.brown : TRACKING_LOOK.cream,
          color: dark ? TRACKING_LOOK.cream : TRACKING_LOOK.brown,
          border: `1px solid color-mix(in srgb, ${TRACKING_LOOK.mutedSaffron} 45%, ${dark ? TRACKING_LOOK.brown : TRACKING_LOOK.cream})`,
        }}
      >
        <p
          className="text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ color: TRACKING_LOOK.saffron }}
        >
          Map
        </p>
        <p
          className="text-xl font-bold tracking-tight"
          style={{ color: dark ? TRACKING_LOOK.cream : TRACKING_LOOK.brown }}
        >
          Map proof is not on this ticket yet
        </p>
        <p className="text-sm" style={{ color: dark ? TRACKING_LOOK.mutedSaffron : TRACKING_LOOK.brownSoft }}>
          {typeof eta === "number"
            ? `Scored ETA ${eta} min stays until the restaurant pin, user pin, and road lookup return.`
            : "The restaurant pin, user pin, and road lookup will appear here once the kitchen ticket is ready."}
        </p>
      </section>
    );
  }

  const lookupOk = roadLookupOk(proof);

  return (
    <section className="grid gap-3" aria-label="Map proof" style={{ fontFamily: trackingFont }}>
      <RouteMap proof={proof} compact={compact} dark={dark || !compact} />
      {compact || !showFacts ? null : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
              Restaurant pin
            </dt>
            <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
              {proof.restaurant_id}
              <span className="mt-0.5 block text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
                {pinLabel(proof.restaurant_pin)}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
              User pin
            </dt>
            <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
              {pinLabel(proof.user_pin)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
              Kitchen time
            </dt>
            <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
              {proof.prep_minutes} min
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
              Road distance
            </dt>
            <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
              {lookupOk ? `${proof.road_km} km · ${proof.road_minutes} min` : "Unavailable"}
            </dd>
          </div>
        </dl>
      )}
      {lookupOk ? (
        <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
          Road time comes from OpenRouteService on OpenStreetMap roads. This is not live traffic.
        </p>
      ) : (
        <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
          The road lookup was unavailable. Scored ETA {proof.scored_eta_minutes} min stays on this
          ticket. This is not live traffic.
        </p>
      )}
      {proof.osm_proof_url ? (
        <a
          href={proof.osm_proof_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 min-w-11 items-center text-base font-semibold underline underline-offset-4"
          style={{ color: TRACKING_LOOK.terracotta }}
        >
          OpenStreetMap proof
        </a>
      ) : (
        <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
          OpenStreetMap proof link is not available for these pins.
        </p>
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
  const lookupOk = roadLookupOk(proof);
  const scored =
    proof && typeof proof.scored_eta_minutes === "number"
      ? `${proof.scored_eta_minutes} min`
      : typeof fallbackEta === "number"
        ? `${fallbackEta} min`
        : "Still being scored";
  const expectedMinutes = deliveryEtaMinutes(proof, fallbackEta);
  const expected = typeof expectedMinutes === "number" ? `${expectedMinutes} min` : scored;

  return (
    <article
      className="grid gap-3 rounded-[1.2rem] p-3"
      style={{
        ...trackingSurface,
        border: `1px solid color-mix(in srgb, ${TRACKING_LOOK.mutedSaffron} 40%, ${TRACKING_LOOK.cream})`,
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
        <PlatedFood name={name} size="sm" />
        <div className="grid gap-2">
          <p
            className="text-xs font-semibold uppercase tracking-[0.14em]"
            style={{ color: TRACKING_LOOK.saffron }}
          >
            Dish
          </p>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xl font-bold leading-tight tracking-tight" style={{ color: TRACKING_LOOK.brown }}>
                {typeof quantity === "number" && quantity > 1 ? `${quantity} × ` : ""}
                {name}
              </p>
              <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
                {restaurant?.trim() ? restaurant : "Restaurant on the ticket"}
              </p>
            </div>
            <p className="font-semibold" style={{ color: TRACKING_LOOK.brown }}>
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
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
            Price
          </dt>
          <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
            <Rupee value={price} />
            {typeof quantity === "number" ? ` · qty ${quantity}` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
            Kitchen time
          </dt>
          <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
            {kitchen}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
            Road km
          </dt>
          <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
            {lookupOk ? `${proof?.road_km} km` : proof ? "Unavailable" : "Waiting on the map"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
            Expected delivery
          </dt>
          <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
            {expected}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
            Scored ETA
          </dt>
          <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
            {scored}
          </dd>
        </div>
      </dl>
      {children}
    </article>
  );
}
