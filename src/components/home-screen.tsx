"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  api,
  formatApiError,
  normalizeDishes,
  normalizeRestaurants,
} from "@/components/genie/api";
import type { CartState, Dish, OrderState, Restaurant, UserProfile } from "@/components/genie/types";

const PAGE = "#F4EFE6";
const CARD = "#FFF9F2";
const TEXT = "#241C17";
const ACCENT = "#D4683A";
const MUTED = "#6B5348";
const LINE = "rgb(36 28 23 / 10%)";
const DISPLAY = 'var(--font-fraunces, "Fraunces"), Fraunces, Georgia, serif';
const BODY = 'var(--font-outfit, "Outfit"), Outfit, "Segoe UI", sans-serif';
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Outfit:wght@400;500;600;700&display=swap";
const NEARBY_COUNT = 6;
const SEARCH_COUNT = 12;
const PLATE_TONES = ["#E8C4A8", "#D9B48A", "#C9A07A", "#E2B089", "#CFA888", "#D7A57A"] as const;

type HomeDish = {
  dish: Dish;
  restaurant: Restaurant;
  etaMinutes: number | null;
};

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function dietLabel(vegType?: string) {
  if (vegType === "veg") return "Veg";
  if (vegType === "egg") return "Egg";
  if (vegType === "nonveg") return "Non-veg";
  return "Diet n/a";
}

function dishFitsProfile(dish: Dish, diet?: string, allergens?: string[]) {
  if (diet === "veg" && dish.veg_type !== "veg") return false;
  if (diet === "jain" && dish.jain_friendly !== true) return false;
  if (diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  const blocked = new Set((allergens ?? []).map((item) => item.toLowerCase()));
  return !(dish.allergens ?? []).some((allergen) => blocked.has(allergen.toLowerCase()));
}

function restaurantEta(restaurant: Restaurant): number | null {
  return typeof restaurant.eta === "number" ? restaurant.eta : null;
}

function subscribeToClock() {
  return () => {};
}

function localGreeting() {
  return greetingForHour(new Date().getHours());
}

function serverGreeting() {
  return "Good evening";
}

function baseDishName(name: string) {
  return name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
}

function plateTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PLATE_TONES[hash % PLATE_TONES.length];
}

function dishMatchesQuery(item: HomeDish, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack =
    `${item.dish.name} ${item.restaurant.name} ${item.restaurant.cuisine ?? ""} ${item.dish.veg_type ?? ""}`.toLowerCase();
  return haystack.includes(needle);
}

function pickNearby(candidates: HomeDish[], limit: number, fillRepeats: boolean) {
  const picked: HomeDish[] = [];
  const seenDish = new Set<string>();
  const seenBase = new Set<string>();
  const seenRestaurant = new Set<string>();
  const seenPlate = new Set<string>();

  const take = (item: HomeDish, uniqueRestaurant: boolean, uniqueBase: boolean) => {
    if (picked.length >= limit) return;
    if (seenDish.has(item.dish.id)) return;
    const plateKey = `${item.restaurant.id}|${item.dish.name.toLowerCase()}`;
    if (seenPlate.has(plateKey)) return;
    if (uniqueRestaurant && seenRestaurant.has(item.restaurant.id)) return;
    const base = baseDishName(item.dish.name).toLowerCase();
    if (uniqueBase && seenBase.has(base)) return;
    seenDish.add(item.dish.id);
    seenPlate.add(plateKey);
    seenBase.add(base);
    seenRestaurant.add(item.restaurant.id);
    picked.push(item);
  };

  for (const item of candidates) take(item, true, true);
  for (const item of candidates) take(item, true, false);
  if (fillRepeats) {
    for (const item of candidates) take(item, false, true);
    for (const item of candidates) take(item, false, false);
  }
  return picked;
}

async function loadCityDishes(user: UserProfile, query: string): Promise<HomeDish[]> {
  const city = user.city?.trim();
  if (!city) return [];

  const params = new URLSearchParams({ city });
  const restaurants = normalizeRestaurants(await api(`/api/restaurants?${params.toString()}`));
  const open = restaurants.filter((restaurant) => restaurant.is_open !== false);
  const searching = query.trim().length > 0;
  const pool = searching ? open : open.slice(0, 8);

  const menus = await Promise.all(
    pool.map(async (restaurant) => {
      try {
        const dishes = normalizeDishes(
          await api(`/api/restaurants/${encodeURIComponent(restaurant.id)}/menu`),
        );
        return { restaurant, dishes };
      } catch {
        return { restaurant, dishes: [] as Dish[] };
      }
    }),
  );

  const candidates: HomeDish[] = [];
  for (const { restaurant, dishes } of menus) {
    for (const dish of dishes) {
      if (!dishFitsProfile(dish, user.diet, user.allergens)) continue;
      const item: HomeDish = {
        dish,
        restaurant,
        etaMinutes: restaurantEta(restaurant),
      };
      if (!dishMatchesQuery(item, query)) continue;
      candidates.push(item);
    }
  }

  return pickNearby(candidates, searching ? SEARCH_COUNT : NEARBY_COUNT, !searching);
}

function PlatedDish({ name }: { name: string }) {
  const tone = plateTone(name);
  return (
    <div className="tg-home-plate" aria-hidden="true" style={{ ["--plate-tone" as string]: tone }}>
      <span className="tg-home-plate-rim" />
      <span className="tg-home-plate-well">
        <span className="tg-home-plate-name">{name}</span>
      </span>
    </div>
  );
}

export function HomeScreen({
  user,
  cart,
  order,
  onOpenMenu,
  onOpenGenie,
  onOpenCart,
  onTrack,
}: {
  user: UserProfile;
  cart: CartState;
  order: OrderState | null;
  onOpenMenu: () => void;
  onOpenGenie: () => void;
  onOpenCart: () => void;
  onTrack: () => void;
}) {
  const greeting = useSyncExternalStore(subscribeToClock, localGreeting, serverGreeting);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    dishes: HomeDish[];
    error: string | null;
  } | null>(null);

  const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const city = user.city?.trim() ?? "";
  const cityLabel = city || "No city saved";
  const firstName = user.name?.trim().split(/\s+/)[0] ?? "";
  const allergenKey = (user.allergens ?? []).join(",");
  const requestKey = `${city}|${user.diet ?? ""}|${allergenKey}|${debouncedQuery}|${reloadKey}`;
  const loading = Boolean(city) && (!result || result.key !== requestKey);
  const dishes = !city ? [] : result?.key === requestKey ? result.dishes : [];
  const error = !city ? null : result?.key === requestKey ? result.error : null;

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    const id = "tg-home-fonts";
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    void loadCityDishes(user, debouncedQuery)
      .then((next) => {
        if (cancelled) return;
        setResult({ key: requestKey, dishes: next, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          dishes: [],
          error: formatApiError(err, "GET /api/restaurants"),
        });
      });
    return () => {
      cancelled = true;
    };
    // Reload when city, diet, allergens, search, or retry changes. The user object is read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const emptyCopy = useMemo(() => {
    if (!city) return "Save a city to see nearby dishes.";
    if (debouncedQuery) return `No dishes in ${city} match “${debouncedQuery}”.`;
    return `No open kitchens in ${city} right now.`;
  }, [city, debouncedQuery]);

  return (
    <section
      className="tg-home"
      style={{
        display: "grid",
        gap: 22,
        color: TEXT,
        fontFamily: BODY,
        background: PAGE,
        borderRadius: 28,
        padding: 16,
      }}
    >
      <style>{`
        .tg-home, .tg-home * { box-sizing: border-box; }
        .tg-home { font-family: ${BODY}; color: ${TEXT}; }
        .tg-home button, .tg-home input { font-family: ${BODY}; }
        .tg-home-display { font-family: ${DISPLAY}; }
        .tg-home-top {
          display: grid; gap: 14px;
        }
        .tg-home-kicker {
          margin: 0; font-size: 13px; font-weight: 600; letter-spacing: 0.08em;
          text-transform: uppercase; color: ${ACCENT};
        }
        .tg-home-place {
          margin: 0; font-size: 15px; font-weight: 600; color: ${TEXT};
        }
        .tg-home-hello {
          margin: 0; font-size: clamp(2rem, 6vw, 3.1rem); line-height: 1.05;
          letter-spacing: -0.03em; font-weight: 560; color: ${TEXT};
        }
        .tg-home-ask {
          min-height: 48px; min-width: 44px; border: 0; border-radius: 999px;
          padding: 0 22px; background: ${ACCENT}; color: ${TEXT}; font-size: 16px;
          font-weight: 650; cursor: pointer; justify-self: start;
        }
        .tg-home-search {
          display: flex; align-items: center; gap: 10px; min-height: 48px;
          background: ${CARD}; border: 1px solid ${LINE}; border-radius: 16px; padding: 0 14px;
        }
        .tg-home-search input {
          flex: 1; min-width: 0; border: 0; outline: none; background: transparent;
          color: ${TEXT}; font-size: 16px; min-height: 44px;
        }
        .tg-home-nav {
          display: flex; flex-wrap: wrap; gap: 8px;
        }
        .tg-home-nav button {
          min-height: 44px; min-width: 44px; border-radius: 999px; padding: 0 16px;
          border: 1px solid ${LINE}; background: ${CARD}; color: ${TEXT};
          font-weight: 650; cursor: pointer;
        }
        .tg-home-grid {
          display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr);
        }
        .tg-home-card {
          background: ${CARD}; border: 1px solid ${LINE}; border-radius: 22px;
          overflow: hidden; display: grid;
        }
        .tg-home-card-hit {
          width: 100%; padding: 14px 14px 8px; border: 0; background: transparent;
          color: inherit; text-align: left; cursor: pointer; display: grid; gap: 12px;
        }
        .tg-home-plate {
          position: relative; width: 100%; aspect-ratio: 1.35 / 1; border-radius: 18px;
          display: grid; place-items: center;
          background:
            radial-gradient(circle at 50% 42%, #fffaf3 0 42%, transparent 43%),
            linear-gradient(180deg, #efe4d4, #e4d3bf);
        }
        .tg-home-plate-rim {
          position: absolute; inset: 10%; border-radius: 50%;
          background: radial-gradient(circle at 50% 40%, #fffdf8, var(--plate-tone) 72%, #b9845c);
          box-shadow: inset 0 0 0 7px rgb(255 249 242 / 70%), 0 10px 18px rgb(36 28 23 / 12%);
        }
        .tg-home-plate-well {
          position: relative; z-index: 1; width: 62%; aspect-ratio: 1; border-radius: 50%;
          display: grid; place-items: center; padding: 10px;
          background: radial-gradient(circle at 50% 38%, #fff9f2, #f3e4d2);
        }
        .tg-home-plate-name {
          font-family: ${DISPLAY}; font-size: clamp(0.92rem, 2.4vw, 1.15rem);
          line-height: 1.15; text-align: center; letter-spacing: -0.02em; color: ${TEXT};
          display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
        }
        .tg-home-dish {
          margin: 0; font-size: 1.15rem; line-height: 1.2; letter-spacing: -0.02em; font-weight: 560;
        }
        .tg-home-meta { margin: 4px 0 0; font-size: 14px; color: ${MUTED}; line-height: 1.35; }
        .tg-home-price {
          margin: 0; padding: 0 14px 14px; font-size: 16px; font-weight: 700; color: ${TEXT};
        }
        .tg-home-skel {
          min-height: 220px; border-radius: 22px; background: ${CARD}; border: 1px solid ${LINE};
        }
        .tg-home-state {
          background: ${CARD}; border: 1px solid ${LINE}; border-radius: 18px; padding: 16px;
          display: grid; gap: 12px;
        }
        .tg-home-state p { margin: 0; }
        .tg-home-retry {
          min-height: 44px; min-width: 44px; border: 0; border-radius: 999px; padding: 0 16px;
          background: ${ACCENT}; color: ${CARD}; font-weight: 650; cursor: pointer; justify-self: start;
        }
        .tg-home :focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
        @media (min-width: 640px) {
          .tg-home { padding: 22px; }
          .tg-home-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (min-width: 960px) {
          .tg-home-top { grid-template-columns: minmax(0, 1fr) auto; align-items: end; }
          .tg-home-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .tg-home, .tg-home * { animation: none !important; transition: none !important; }
        }
      `}</style>

      <header className="tg-home-top">
        <div style={{ display: "grid", gap: 8 }}>
          <p className="tg-home-kicker">Twiggy Genie</p>
          <p className="tg-home-place">{cityLabel}</p>
          <h1 className="tg-home-hello tg-home-display">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h1>
        </div>
        <button type="button" className="tg-home-ask" onClick={onOpenGenie} style={{ ...tap, minHeight: 48 }}>
          Ask Genie
        </button>
      </header>

      <label className="tg-home-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" stroke={ACCENT} strokeWidth="1.8" />
          <path d="M16 16.5 20 20.5" stroke={ACCENT} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={city ? `Search ${city}` : "Search dishes"}
          aria-label={city ? `Search dishes in ${city}` : "Search dishes"}
          disabled={!city}
        />
      </label>

      <div className="tg-home-nav" aria-label="Home shortcuts">
        <button type="button" onClick={onOpenMenu} style={tap}>
          Menu
        </button>
        <button type="button" onClick={onOpenCart} style={tap}>
          {cartCount > 0 ? `Cart · ${cartCount}` : "Cart"}
        </button>
        {order ? (
          <button type="button" onClick={onTrack} style={tap}>
            Track order
          </button>
        ) : null}
      </div>

      <div>
        <h2 className="tg-home-display" style={{ margin: "0 0 12px", fontSize: 22, letterSpacing: "-0.02em" }}>
          {debouncedQuery ? `In ${cityLabel}` : "Nearby"}
        </h2>

        {loading ? (
          <div className="tg-home-grid" role="status" aria-live="polite" aria-label="Loading nearby dishes">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="tg-home-skel" />
            ))}
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="tg-home-state">
            <p>Could not load dishes.</p>
            <button
              type="button"
              className="tg-home-retry"
              onClick={() => setReloadKey((value) => value + 1)}
              style={tap}
            >
              Retry
            </button>
          </div>
        ) : null}

        {!loading && !error && dishes.length === 0 ? (
          <div role="status" className="tg-home-state">
            <p>{emptyCopy}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {city ? (
                <button
                  type="button"
                  className="tg-home-retry"
                  onClick={() => setReloadKey((value) => value + 1)}
                  style={tap}
                >
                  Retry
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenMenu}
                style={{
                  ...tap,
                  minHeight: 44,
                  borderRadius: 999,
                  padding: "0 16px",
                  border: `1px solid ${LINE}`,
                  background: CARD,
                  color: TEXT,
                  fontWeight: 650,
                  cursor: "pointer",
                }}
              >
                Menu
              </button>
            </div>
          </div>
        ) : null}

        {!loading && !error && dishes.length > 0 ? (
          <div className="tg-home-grid">
            {dishes.map((item) => (
              <article key={item.dish.id} className="tg-home-card">
                <button
                  type="button"
                  className="tg-home-card-hit"
                  onClick={onOpenMenu}
                  style={tap}
                  aria-label={`${item.dish.name} from ${item.restaurant.name}`}
                >
                  <PlatedDish name={item.dish.name} />
                  <div>
                    <p className="tg-home-dish tg-home-display">{item.dish.name}</p>
                    <p className="tg-home-meta">{item.restaurant.name}</p>
                    <p className="tg-home-meta">
                      {dietLabel(item.dish.veg_type)}
                      {" · "}
                      {typeof item.etaMinutes === "number" ? `${item.etaMinutes} min` : "ETA n/a"}
                    </p>
                  </div>
                </button>
                <p className="tg-home-price">
                  {typeof item.dish.price === "number" ? `₹${item.dish.price}` : "Price n/a"}
                </p>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
