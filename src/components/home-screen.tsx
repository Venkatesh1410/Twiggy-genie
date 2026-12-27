"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  api,
  formatApiError,
  normalizeDishes,
  normalizeRestaurants,
} from "@/components/genie/api";
import type { CartState, Dish, OrderState, Restaurant, UserProfile } from "@/components/genie/types";
import { GroupCartStrip } from "@/components/group-cart-strip";
import { GroupOrder } from "@/components/group-order";
import { HomeBonusRow } from "@/components/home-bonus-row";

const STONE = "#16110E";
const STONE_RAISE = "#221A16";
const IVORY = "#F6EDE2";
const MUTED = "#C4B3A3";
const AMBER = "#E8A33A";
const AMBER_INK = "#1A120C";
const LINE = "rgb(232 196 154 / 22%)";
const GLASS = "rgb(28 21 17 / 72%)";
const DISPLAY = 'var(--font-fraunces, "Fraunces"), Fraunces, Georgia, serif';
const BODY = 'var(--font-outfit, "Outfit"), Outfit, "Segoe UI", sans-serif';
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Outfit:wght@400;500;600;700&display=swap";
const HERO_SRC = "/food/hero-table.jpg";
const NEARBY_COUNT = 6;
const SEARCH_COUNT = 12;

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

function dishPhotoSlug(name: string) {
  return baseDishName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function dishPhotoSrc(name: string) {
  const slug = dishPhotoSlug(name);
  return slug ? `/food/dishes/${slug}.jpg` : "";
}

function dishMatchesQuery(item: HomeDish, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack =
    `${item.dish.name} ${item.restaurant.name} ${item.restaurant.cuisine ?? ""} ${item.dish.veg_type ?? ""}`.toLowerCase();
  return haystack.includes(needle);
}

function pickNearby(candidates: HomeDish[], limit: number) {
  const picked: HomeDish[] = [];
  const seenDish = new Set<string>();
  const seenBase = new Set<string>();
  const seenRestaurant = new Set<string>();
  const seenPlate = new Set<string>();

  const take = (item: HomeDish, uniqueRestaurant: boolean) => {
    if (picked.length >= limit) return;
    if (seenDish.has(item.dish.id)) return;
    const plateKey = `${item.restaurant.id}|${item.dish.name.toLowerCase()}`;
    if (seenPlate.has(plateKey)) return;
    if (uniqueRestaurant && seenRestaurant.has(item.restaurant.id)) return;
    const base = baseDishName(item.dish.name).toLowerCase();
    if (seenBase.has(base)) return;
    seenDish.add(item.dish.id);
    seenPlate.add(plateKey);
    seenBase.add(base);
    seenRestaurant.add(item.restaurant.id);
    picked.push(item);
  };

  for (const item of candidates) take(item, true);
  for (const item of candidates) take(item, false);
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

  return pickNearby(candidates, searching ? SEARCH_COUNT : NEARBY_COUNT);
}

function HeroPhoto() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div className="tg-home-hero-fallback" aria-hidden="true" />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="tg-home-hero-photo"
      src={HERO_SRC}
      alt="A table of dosa, biryani, paneer, and chutneys"
      onError={() => setFailed(true)}
    />
  );
}

function DishPhoto({ name }: { name: string }) {
  const src = dishPhotoSrc(name);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src) && failedSrc === src;

  if (!src || failed) {
    return (
      <div className="tg-home-photo tg-home-photo-fallback" aria-hidden="true">
        <span className="tg-home-display">{baseDishName(name)}</span>
      </div>
    );
  }

  return (
    <div className="tg-home-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onError={() => setFailedSrc(src)} />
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
  onOpenVoice,
  onVoiceTranscript,
}: {
  user: UserProfile;
  cart: CartState;
  order: OrderState | null;
  onOpenMenu: () => void;
  onOpenGenie: () => void;
  onOpenCart: () => void;
  onTrack: () => void;
  onOpenVoice?: () => void;
  onVoiceTranscript?: (text: string) => void;
}) {
  const greeting = useSyncExternalStore(subscribeToClock, localGreeting, serverGreeting);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupCode, setGroupCode] = useState<string | null>(null);
  const [groupTick, setGroupTick] = useState(0);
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
    if (!city) return "No city saved";
    if (debouncedQuery) return `No dishes match “${debouncedQuery}”`;
    return `No open kitchens in ${city}`;
  }, [city, debouncedQuery]);

  return (
    <section
      className="tg-home"
      style={{
        color: IVORY,
        fontFamily: BODY,
        background: STONE,
      }}
    >
      <style>{`
        .tg-home, .tg-home * { box-sizing: border-box; }
        .tg-home {
          font-family: ${BODY};
          color: ${IVORY};
          background:
            radial-gradient(120% 80% at 10% 0%, rgb(92 58 32 / 28%), transparent 46%),
            ${STONE};
          border: 1px solid ${LINE};
          border-radius: 32px;
          overflow: hidden;
          box-shadow: 0 24px 60px rgb(18 12 8 / 28%);
        }
        .tg-home button, .tg-home input { font-family: ${BODY}; }
        .tg-home h1, .tg-home h2, .tg-home .tg-home-display {
          font-family: ${DISPLAY};
          color: ${IVORY};
        }
        .tg-home-hero {
          position: relative;
          min-height: 22.5rem;
          isolation: isolate;
        }
        .tg-home-hero-photo, .tg-home-hero-fallback {
          position: absolute; inset: 0; width: 100%; height: 100%;
        }
        .tg-home-hero-photo { object-fit: cover; object-position: 58% 46%; }
        .tg-home-hero-fallback {
          background:
            linear-gradient(180deg, rgb(42 31 24 / 40%), rgb(18 13 10 / 88%)),
            ${STONE_RAISE};
          border-bottom: 1px solid ${LINE};
        }
        .tg-home-hero-veil {
          position: absolute; inset: 0;
          background:
            linear-gradient(180deg, rgb(14 10 8 / 18%) 0%, rgb(14 10 8 / 28%) 38%, rgb(14 10 8 / 82%) 100%),
            linear-gradient(90deg, rgb(14 10 8 / 55%) 0%, rgb(14 10 8 / 12%) 62%, rgb(14 10 8 / 28%) 100%);
        }
        .tg-home-hero-copy {
          position: relative; z-index: 1;
          min-height: 22.5rem;
          display: grid; align-content: end; gap: 14px;
          padding: 28px 20px 26px;
        }
        .tg-home-city {
          margin: 0; justify-self: start;
          min-height: 44px; display: inline-flex; align-items: center;
          padding: 0 16px; border-radius: 999px;
          border: 1px solid ${LINE};
          background: ${GLASS};
          backdrop-filter: blur(16px);
          color: ${IVORY}; font-size: 16px; font-weight: 600;
        }
        .tg-home-hello {
          margin: 0; max-width: 14ch;
          font-size: clamp(2.35rem, 8vw, 4.1rem);
          line-height: 0.98; letter-spacing: -0.035em; font-weight: 560;
        }
        .tg-home-ask {
          min-height: 52px; min-width: 44px; border: 0; border-radius: 999px;
          padding: 0 26px; background: ${AMBER}; color: ${AMBER_INK};
          font-size: 17px; font-weight: 700; cursor: pointer; justify-self: start;
          box-shadow: 0 10px 24px rgb(232 163 58 / 28%);
        }
        .tg-home-body { display: grid; gap: 18px; padding: 18px 16px 20px; }
        .tg-home-tools {
          display: grid; gap: 12px;
          padding: 12px; border-radius: 24px;
          border: 1px solid ${LINE};
          background: ${GLASS};
          backdrop-filter: blur(18px);
        }
        .tg-home-search {
          display: flex; align-items: center; gap: 10px; min-height: 48px;
          background: rgb(18 13 10 / 55%); border: 1px solid ${LINE};
          border-radius: 18px; padding: 0 14px;
        }
        .tg-home-search input {
          flex: 1; min-width: 0; border: 0; outline: none; background: transparent;
          color: ${IVORY}; font-size: 16px; min-height: 44px;
        }
        .tg-home-search input::placeholder { color: ${MUTED}; }
        .tg-home-nav { display: flex; flex-wrap: wrap; gap: 8px; }
        .tg-home-nav button, .tg-home-ghost {
          min-height: 44px; min-width: 44px; border-radius: 999px; padding: 0 16px;
          border: 1px solid ${LINE}; background: rgb(246 237 226 / 6%); color: ${IVORY};
          font-weight: 650; cursor: pointer;
        }
        .tg-home-rail-head {
          display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
        }
        .tg-home-rail-head h2 {
          margin: 0; font-size: clamp(1.45rem, 3vw, 1.9rem); letter-spacing: -0.03em;
        }
        .tg-home-grid {
          display: grid; grid-auto-flow: column; grid-auto-columns: minmax(16.5rem, 78%);
          gap: 14px; overflow-x: auto; padding-bottom: 6px;
          scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch;
        }
        .tg-home-card {
          scroll-snap-align: start;
          background: ${GLASS}; border: 1px solid ${LINE}; border-radius: 26px;
          overflow: hidden; display: grid; backdrop-filter: blur(16px);
        }
        .tg-home-card-hit {
          width: 100%; padding: 0; border: 0; background: transparent;
          color: inherit; text-align: left; cursor: pointer; display: grid;
        }
        .tg-home-photo {
          position: relative; width: 100%; aspect-ratio: 4 / 3; overflow: hidden;
          background: ${STONE_RAISE};
        }
        .tg-home-photo img {
          width: 100%; height: 100%; object-fit: cover; display: block;
        }
        .tg-home-photo-fallback {
          display: grid; place-items: center; padding: 18px;
          background:
            linear-gradient(180deg, rgb(42 31 24 / 55%), rgb(18 13 10 / 88%)),
            ${STONE_RAISE};
          border-bottom: 1px solid ${LINE};
        }
        .tg-home-photo-fallback span {
          font-size: 1.2rem; line-height: 1.2; text-align: center; letter-spacing: -0.02em;
        }
        .tg-home-card-copy { display: grid; gap: 6px; padding: 14px 14px 4px; }
        .tg-home-dish {
          margin: 0; font-size: 1.22rem; line-height: 1.18; letter-spacing: -0.02em; font-weight: 560;
        }
        .tg-home-meta { margin: 0; font-size: 15px; color: ${MUTED}; line-height: 1.4; }
        .tg-home-price {
          margin: 0; padding: 8px 14px 16px; font-size: 17px; font-weight: 700; color: ${IVORY};
        }
        .tg-home-skel {
          min-height: 280px; border-radius: 26px;
          background: linear-gradient(180deg, rgb(42 31 24 / 70%), rgb(22 17 14 / 90%));
          border: 1px solid ${LINE};
        }
        .tg-home-state {
          background: ${GLASS}; border: 1px solid ${LINE}; border-radius: 24px; padding: 18px;
          display: grid; gap: 14px; backdrop-filter: blur(16px);
        }
        .tg-home-state p { margin: 0; color: ${IVORY}; font-size: 17px; }
        .tg-home-retry {
          min-height: 44px; min-width: 44px; border: 0; border-radius: 999px; padding: 0 18px;
          background: ${AMBER}; color: ${AMBER_INK}; font-weight: 700; cursor: pointer; justify-self: start;
        }
        .tg-home :focus-visible { outline: 2px solid ${AMBER}; outline-offset: 2px; }
        @media (max-width: 719px) {
          .tg-home-hero, .tg-home-hero-copy { min-height: 16.25rem; }
          .tg-home-hero-copy { padding: 22px 16px 18px; gap: 10px; }
          .tg-home-hello { font-size: clamp(2rem, 9vw, 2.6rem); }
        }
        @media (min-width: 720px) {
          .tg-home-hero, .tg-home-hero-copy { min-height: 26rem; }
          .tg-home-hero-copy { padding: 36px 28px 32px; }
          .tg-home-body { padding: 22px 22px 24px; gap: 20px; }
          .tg-home-tools { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
          .tg-home-grid {
            grid-auto-flow: row; grid-auto-columns: unset;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            overflow: visible;
          }
        }
        @media (min-width: 1040px) {
          .tg-home-hero, .tg-home-hero-copy { min-height: 28.5rem; }
          .tg-home-hero-copy {
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: end;
          }
          .tg-home-hello { grid-column: 1; }
          .tg-home-city { grid-column: 1; }
          .tg-home-ask { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
          .tg-home-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .tg-home, .tg-home * { animation: none !important; transition: none !important; }
        }
      `}</style>

      <div className="tg-home-hero">
        <HeroPhoto />
        <div className="tg-home-hero-veil" />
        <div className="tg-home-hero-copy">
          <p className="tg-home-city">{cityLabel}</p>
          <h1 className="tg-home-hello tg-home-display">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <button type="button" className="tg-home-ask" onClick={onOpenGenie} style={{ ...tap, minHeight: 52 }}>
            Ask Genie
          </button>
        </div>
      </div>

      <div className="tg-home-body">
        <div className="tg-home-tools">
          <label className="tg-home-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" stroke={AMBER} strokeWidth="1.8" />
              <path d="M16 16.5 20 20.5" stroke={AMBER} strokeWidth="1.8" strokeLinecap="round" />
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
        </div>

        <HomeBonusRow
          onOpenGenie={onOpenGenie}
          onOpenVoice={onOpenVoice}
          onOpenGroup={() => setGroupOpen(true)}
          onPickSuggestion={() => onOpenGenie()}
          onVoiceTranscript={onVoiceTranscript}
        />

        <GroupCartStrip
          key={groupTick}
          onOpen={(code) => {
            setGroupCode(code);
            setGroupOpen(true);
          }}
        />

        {groupOpen ? (
          <GroupOrder
            code={groupCode}
            user={user}
            onClose={() => {
              setGroupOpen(false);
              setGroupTick((value) => value + 1);
            }}
          />
        ) : null}

        <div>
          <div className="tg-home-rail-head" style={{ marginBottom: 14 }}>
            <h2 className="tg-home-display">{debouncedQuery ? `In ${cityLabel}` : "Nearby"}</h2>
          </div>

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
                <button type="button" className="tg-home-ghost" onClick={onOpenMenu} style={tap}>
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
                    <DishPhoto name={item.dish.name} />
                    <div className="tg-home-card-copy">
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
      </div>
    </section>
  );
}
