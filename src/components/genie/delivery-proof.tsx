"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import type { MapProof } from "@/lib/map-proof-types";

export const LOOK = {
  paper: "#2A221C",
  card: "rgb(244 239 230 / 10%)",
  ink: "#F4EFE6",
  accent: "#E8A15A",
  inkSoft: "#C4B09A",
  line: "rgb(232 196 154 / 28%)",
  stone: "#241C17",
  glass: "rgb(42 34 28 / 72%)",
} as const;

export const titleFont = 'var(--font-fraunces, Fraunces), Fraunces, "Times New Roman", serif';
export const uiFont = "var(--font-outfit, Outfit), Outfit, ui-sans-serif, system-ui, sans-serif";

export const TRACKING_LOOK = {
  saffron: LOOK.accent,
  terracotta: LOOK.accent,
  brown: LOOK.ink,
  cream: LOOK.paper,
  mutedSaffron: LOOK.accent,
  creamDeep: LOOK.card,
  brownSoft: LOOK.inkSoft,
  mapLine: LOOK.ink,
  mapStreet: LOOK.ink,
} as const;

export const trackingFont = uiFont;

export const trackingSurface: CSSProperties = {
  fontFamily: uiFont,
  background: LOOK.glass,
  color: LOOK.ink,
  ["--foreground" as string]: LOOK.ink,
  ["--muted-foreground" as string]: LOOK.inkSoft,
  ["--card" as string]: LOOK.card,
  ["--card-foreground" as string]: LOOK.ink,
  ["--background" as string]: LOOK.paper,
  ["--primary" as string]: LOOK.accent,
  ["--primary-foreground" as string]: LOOK.stone,
  ["--border" as string]: LOOK.line,
};

const SIZE_SUFFIX = /\s*\((?:Regular|Large|Special|Combo)\)\s*$/i;

export const ticketCss = `
  .twiggy-ticket, .twiggy-ticket.twiggy-panel, .twiggy-ticket.twiggy-preview, .twiggy-proof {
    box-sizing: border-box;
    display: grid;
    gap: 1.05rem;
    width: 100%;
    padding: 1.15rem 1.15rem 5.5rem;
    border-radius: 1.75rem;
    background: ${LOOK.glass};
    color: ${LOOK.ink};
    font-family: ${uiFont};
    border: 1px solid ${LOOK.line};
    box-shadow: 0 22px 48px rgb(0 0 0 / 32%);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
  }
  .twiggy-proof {
    padding: 0.95rem;
    border-radius: 1.35rem;
    background: ${LOOK.card};
  }
  .twiggy-ticket *, .twiggy-ticket *::before, .twiggy-ticket *::after,
  .twiggy-proof *, .twiggy-proof *::before, .twiggy-proof *::after { box-sizing: border-box; }
  .twiggy-ticket h2, .twiggy-ticket .dish-name, .twiggy-ticket .plate-name, .twiggy-proof .dish-name {
    font-family: ${titleFont};
    font-weight: 600;
    letter-spacing: -0.02em;
    color: ${LOOK.ink};
  }
  .twiggy-ticket h2 { margin: 0; font-size: 2rem; line-height: 1.1; }
  .twiggy-ticket p, .twiggy-ticket dd, .twiggy-ticket dt, .twiggy-ticket li, .twiggy-ticket span, .twiggy-ticket a, .twiggy-ticket button, .twiggy-ticket label, .twiggy-ticket strong,
  .twiggy-proof p, .twiggy-proof dd, .twiggy-proof dt, .twiggy-proof span, .twiggy-proof a {
    font-family: ${uiFont};
  }
  .twiggy-ticket .dish-name, .twiggy-ticket h2, .twiggy-ticket .plate-name { font-family: ${titleFont}; }
  .twiggy-ticket-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
  .twiggy-ticket-card {
    display: grid;
    gap: 0.75rem;
    padding: 0.95rem;
    border-radius: 1.35rem;
    background: ${LOOK.card};
    border: 1px solid ${LOOK.line};
  }
  .twiggy-ticket-row { display: grid; gap: 0.75rem; }
  .twiggy-ticket-split { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
  .twiggy-ticket-muted { color: ${LOOK.inkSoft}; font-size: 0.98rem; }
  .twiggy-ticket-accent { color: ${LOOK.accent}; }
  .twiggy-ticket-price { margin: 0; color: ${LOOK.accent}; font-weight: 650; font-size: 1.1rem; font-family: ${uiFont}; }
  .twiggy-ticket-total { display: flex; align-items: flex-end; justify-content: space-between; gap: 0.75rem; }
  .twiggy-ticket-total strong { font-size: 1.85rem; font-weight: 650; color: ${LOOK.ink}; font-family: ${uiFont}; }
  .twiggy-ticket-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.85rem 1rem; margin: 0; }
  .twiggy-ticket-facts dt { font-size: 0.95rem; color: ${LOOK.inkSoft}; font-weight: 500; }
  .twiggy-ticket-facts dd { margin: 0.2rem 0 0; font-size: 1.05rem; font-weight: 650; color: ${LOOK.ink}; }
  .twiggy-ticket-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .twiggy-ticket-stack { display: grid; gap: 0.5rem; }
  .twiggy-ticket button, .twiggy-ticket a.twiggy-ticket-link, .twiggy-proof a.twiggy-ticket-link {
    min-height: 44px;
    min-width: 44px;
    border: 0;
    cursor: pointer;
    font-weight: 650;
    font-family: ${uiFont};
  }
  .twiggy-ticket button:disabled { opacity: 0.5; cursor: not-allowed; }
  .twiggy-btn-primary, .twiggy-btn-ink, .twiggy-btn-ghost, .twiggy-btn-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    padding: 0 1rem;
  }
  .twiggy-btn-primary { width: 100%; min-height: 48px; background: ${LOOK.accent}; color: ${LOOK.stone}; }
  .twiggy-btn-ink { width: 100%; min-height: 48px; background: ${LOOK.card}; color: ${LOOK.ink}; border: 1px solid ${LOOK.line}; }
  .twiggy-btn-ghost { background: ${LOOK.card}; color: ${LOOK.ink}; border: 1px solid ${LOOK.line}; }
  .twiggy-btn-plain { background: transparent; color: ${LOOK.accent}; }
  .twiggy-btn-icon { width: 44px; padding: 0; background: ${LOOK.card}; color: ${LOOK.ink}; border: 1px solid ${LOOK.line}; font-size: 1.2rem; }
  .twiggy-btn-icon-accent { background: ${LOOK.accent}; color: ${LOOK.stone}; border-color: ${LOOK.accent}; }
  .twiggy-ticket-link { display: inline-flex; align-items: center; color: ${LOOK.accent}; text-underline-offset: 4px; }
  .twiggy-ticket-alert { display: grid; gap: 0.75rem; padding: 0.95rem; border-radius: 1.35rem; background: ${LOOK.card}; border: 1px solid ${LOOK.accent}; }
  .twiggy-ticket-list { display: grid; gap: 0.85rem; margin: 0; padding: 0; list-style: none; }
  .twiggy-qty { min-width: 2rem; text-align: center; font-weight: 650; color: ${LOOK.ink}; }
  .twiggy-check { display: flex; align-items: center; gap: 0.75rem; min-height: 44px; padding: 0.5rem 0.75rem; border-radius: 1.15rem; background: ${LOOK.card}; border: 1px solid ${LOOK.line}; color: ${LOOK.ink}; }
  .twiggy-check input { width: 44px; height: 44px; accent-color: ${LOOK.accent}; }
  .twiggy-steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
  .twiggy-steps li { display: grid; justify-items: center; gap: 0.4rem; text-align: center; }
  .twiggy-step-dot { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 999px; font-weight: 650; }
  .twiggy-step-label { font-size: 0.92rem; font-weight: 650; line-height: 1.2; }
  .twiggy-ticket-eta { margin: 0; font-size: 1.85rem; font-weight: 650; color: ${LOOK.ink}; font-family: ${uiFont}; }
  @media (min-width: 640px) {
    .twiggy-ticket, .twiggy-ticket.twiggy-panel, .twiggy-ticket.twiggy-preview { padding: 1.35rem 1.35rem 1.5rem; }
    .twiggy-ticket h2 { font-size: 2.25rem; }
    .twiggy-ticket-row { grid-template-columns: 6.75rem minmax(0, 1fr); }
    .twiggy-ticket-row-sm { grid-template-columns: 4.5rem minmax(0, 1fr); }
    .twiggy-ticket-facts { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (prefers-reduced-motion: reduce) {
    .twiggy-ticket, .twiggy-ticket * {
      animation: none !important;
      transition: none !important;
      scroll-behavior: auto !important;
    }
  }
`;

export const reducedMotionCss = ticketCss;

export function TicketStyles() {
  return <style>{ticketCss}</style>;
}

export function roadLookupOk(proof?: MapProof | null): boolean {
  return Boolean(
    proof?.road_lookup_available && proof.road_km != null && proof.road_minutes != null,
  );
}

export function deliveryEtaMinutes(
  proof?: MapProof | null,
  fallbackEta?: number | null,
): number | null {
  if (proof && roadLookupOk(proof) && typeof proof.expected_delivery_minutes === "number") {
    return proof.expected_delivery_minutes;
  }
  if (proof && roadLookupOk(proof) && typeof proof.prep_minutes === "number") {
    return proof.prep_minutes + (proof.road_minutes as number);
  }
  if (proof && typeof proof.scored_eta_minutes === "number") {
    return proof.scored_eta_minutes;
  }
  return typeof fallbackEta === "number" ? fallbackEta : null;
}

export function kitchenMinutes(proof?: MapProof | null): number | null {
  return proof && typeof proof.prep_minutes === "number" ? proof.prep_minutes : null;
}

export function roadMinutes(proof?: MapProof | null): number | null {
  return roadLookupOk(proof) && typeof proof?.road_minutes === "number" ? proof.road_minutes : null;
}

export function dishPhotoSlug(name?: string): string | null {
  const raw = (name ?? "").trim();
  if (!raw) return null;
  const base = raw.replace(SIZE_SUFFIX, "").trim();
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || null;
}

export function matchingPhoto(name?: string): string | null {
  const slug = dishPhotoSlug(name);
  return slug ? `/food/dishes/${slug}.jpg` : null;
}

export function dietLabel(vegType?: string) {
  if (vegType === "veg") return "Veg";
  if (vegType === "egg") return "Egg";
  if (vegType === "nonveg") return "Non-veg";
  if (vegType === "jain") return "Jain";
  return null;
}

export function allergenLabel(allergens?: string[]) {
  if (!allergens || allergens.length === 0) return "No listed allergens";
  return allergens.map((item) => item.replaceAll("_", " ")).join(", ");
}

export function rupeeLabel(value?: number) {
  return typeof value === "number" ? `₹${value}` : "Price on request";
}

export function DishPhoto({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const src = matchingPhoto(name);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = Boolean(src) && failedSrc !== src;
  const compact = size === "sm";
  const height = size === "lg" ? "11rem" : compact ? "4.5rem" : "6.75rem";

  const plate: CSSProperties = {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: compact ? "4.5rem" : "100%",
    minWidth: compact ? "4.5rem" : undefined,
    height,
    minHeight: height,
    borderRadius: compact ? "1.05rem" : "1.25rem",
    overflow: "hidden",
    background: showPhoto
      ? LOOK.paper
      : `radial-gradient(circle at 50% 42%, ${LOOK.card} 0 46%, ${LOOK.paper} 47% 62%, ${LOOK.accent} 63% 68%, ${LOOK.card} 69%)`,
    color: LOOK.ink,
    border: `1px solid ${LOOK.line}`,
  };

  if (!showPhoto) {
    return (
      <div className="twiggy-plate" data-size={size} style={plate} role="img" aria-label={name}>
        <span
          className="plate-name"
          style={{
            fontFamily: titleFont,
            fontSize: compact ? "0.78rem" : size === "lg" ? "1.15rem" : "0.95rem",
            fontWeight: 600,
            lineHeight: 1.2,
            textAlign: "center",
            padding: compact ? "0.4rem" : "0.85rem",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: compact ? 3 : 4,
            WebkitBoxOrient: "vertical",
            color: LOOK.ink,
          }}
        >
          {name}
        </span>
      </div>
    );
  }

  return (
    <div className="twiggy-plate" data-size={size} style={plate}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src ?? undefined}
        alt={name}
        loading="eager"
        onError={() => setFailedSrc(src)}
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    </div>
  );
}

export function TicketFacts({
  proof,
  fallbackEta,
  quantity,
  total,
}: {
  proof?: MapProof | null;
  fallbackEta?: number | null;
  quantity?: number;
  total?: number;
}) {
  const kitchen = kitchenMinutes(proof);
  const road = roadMinutes(proof);
  const expected = deliveryEtaMinutes(proof, fallbackEta);
  const lookupFailed = Boolean(proof && !roadLookupOk(proof));
  const scored = proof && typeof proof.scored_eta_minutes === "number" ? proof.scored_eta_minutes : null;

  return (
    <dl className="twiggy-ticket-facts">
      {typeof quantity === "number" ? (
        <div>
          <dt>Quantity</dt>
          <dd>{quantity}</dd>
        </div>
      ) : null}
      {typeof total === "number" ? (
        <div>
          <dt>Total</dt>
          <dd>{rupeeLabel(total)}</dd>
        </div>
      ) : null}
      <div>
        <dt>Kitchen time</dt>
        <dd>{typeof kitchen === "number" ? `${kitchen} min` : "Pending"}</dd>
      </div>
      <div>
        <dt>Road time</dt>
        <dd>{typeof road === "number" ? `${road} min` : lookupFailed ? "Unavailable" : "Pending"}</dd>
      </div>
      <div>
        <dt>Expected delivery</dt>
        <dd>{typeof expected === "number" ? `${expected} min` : "Pending"}</dd>
      </div>
      {typeof scored === "number" ? (
        <div>
          <dt>Scored ETA</dt>
          <dd>{scored} min</dd>
        </div>
      ) : null}
    </dl>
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
  const dark = tone === "map";

  return (
    <section
      className="twiggy-proof"
      aria-label="Map proof"
      style={{
        ...trackingSurface,
        padding: compact ? "0.85rem" : "1rem",
        background: dark ? LOOK.stone : LOOK.card,
        color: LOOK.ink,
        border: `1px solid ${LOOK.line}`,
      }}
    >
      <TicketStyles />
      {showFacts ? <TicketFacts proof={proof} fallbackEta={fallbackEta} /> : null}
      {proof?.osm_proof_url ? (
        <a
          href={proof.osm_proof_url}
          target="_blank"
          rel="noreferrer"
          className="twiggy-ticket-link"
          style={{ color: LOOK.accent }}
        >
          OpenStreetMap proof
        </a>
      ) : (
        <p className="twiggy-ticket-muted" style={{ margin: 0, color: LOOK.inkSoft }}>
          Map proof unavailable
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
  const diet = dietLabel(vegType);
  const lineTotal =
    typeof price === "number" && typeof quantity === "number" ? price * quantity : price;

  return (
    <article className="twiggy-ticket-card">
      <TicketStyles />
      <div className="twiggy-ticket-row twiggy-ticket-row-sm">
        <DishPhoto name={name} size="sm" />
        <div className="twiggy-ticket-stack">
          <div className="twiggy-ticket-split">
            <div>
              <p className="dish-name" style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.2 }}>
                {name}
              </p>
              {restaurant?.trim() ? (
                <p className="twiggy-ticket-muted" style={{ margin: "0.25rem 0 0" }}>
                  {restaurant}
                </p>
              ) : null}
            </div>
            <p className="twiggy-ticket-price">{rupeeLabel(typeof lineTotal === "number" ? lineTotal : undefined)}</p>
          </div>
          <p style={{ margin: 0 }}>
            {typeof quantity === "number" ? `Quantity ${quantity}` : null}
            {typeof quantity === "number" && typeof price === "number" ? " · " : null}
            {typeof price === "number" ? `${rupeeLabel(price)} each` : null}
          </p>
          <p className="twiggy-ticket-muted" style={{ margin: 0 }}>
            {[diet, allergenLabel(allergens)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {proof || typeof fallbackEta === "number" ? (
        <TicketFacts
          proof={proof}
          fallbackEta={fallbackEta}
          quantity={quantity}
          total={typeof lineTotal === "number" ? lineTotal : undefined}
        />
      ) : null}
      {children}
    </article>
  );
}
