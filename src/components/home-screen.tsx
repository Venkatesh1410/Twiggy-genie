"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  api,
  formatApiError,
  normalizeDishes,
  normalizeRestaurants,
} from "@/components/genie/api";
import { CUISINES, type CartState, type Dish, type OrderState, type Restaurant, type UserProfile } from "@/components/genie/types";

const SAFFRON = "#E36A2C";
const TERRACOTTA = "#C4512A";
const BROWN = "#3A2418";
const CREAM = "#F6EFE4";
const MUTED_SAFFRON = "#E08A3C";
const CREAM_CARD = "#FFF8EE";
const FONT = 'var(--font-plus-jakarta), "Plus Jakarta Sans", sans-serif';
const DISH_TARGET = 6;
const HOME_CATEGORIES = CUISINES.filter((item) => item !== "Seafood");

type HomeDish = {
  dish: Dish;
  restaurant: Restaurant;
  etaMinutes: number | null;
  photo: string;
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

function photoForDish(name: string, cuisine?: string) {
  const haystack = `${name} ${cuisine ?? ""}`.toLowerCase();
  if (/(dosa|idli|vada|uttapam|upma|pongal|sambar)/.test(haystack)) return "/food/dosa.jpg";
  if (/(biryani|pulao|rice)/.test(haystack)) return "/food/biryani.jpg";
  if (/(curry|masala|paneer|chicken|korma|tikka|dal|gravy)/.test(haystack)) return "/food/curry.jpg";
  if (/(chaat|pani|bhel|pav|street)/.test(haystack)) return "/food/street.jpg";
  return "/food/table.jpg";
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

function cartTotal(cart: CartState): number | null {
  if (typeof cart.total === "number") return cart.total;
  if (cart.items.length === 0) return 0;
  if (cart.items.every((item) => typeof item.price === "number")) {
    return cart.items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  }
  return null;
}

function dishMatchesQuery(item: HomeDish, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = `${item.dish.name} ${item.restaurant.name} ${item.restaurant.cuisine ?? ""} ${item.dish.veg_type ?? ""}`.toLowerCase();
  return haystack.includes(needle);
}

function FoodPhoto({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [current, setCurrent] = useState(src);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={className}
        aria-hidden="true"
        style={{
          background: `linear-gradient(160deg, ${MUTED_SAFFRON}, ${TERRACOTTA})`,
        }}
      />
    );
  }

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      onError={() => {
        if (current !== "/food/table.jpg") setCurrent("/food/table.jpg");
        else setFailed(true);
      }}
      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
}

function CategoryIcon({ cuisine }: { cuisine: string }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (cuisine === "South Indian") {
    return (
      <svg {...common}>
        <ellipse cx="12" cy="14" rx="8" ry="4" />
        <path d="M6 14c1.5-5 10.5-5 12 0" />
      </svg>
    );
  }
  if (cuisine === "North Indian") {
    return (
      <svg {...common}>
        <path d="M5 16c2-6 12-6 14 0" />
        <path d="M8 16v2h8v-2" />
        <circle cx="12" cy="8" r="2" />
      </svg>
    );
  }
  if (cuisine === "Chinese") {
    return (
      <svg {...common}>
        <path d="M4 14h16" />
        <path d="M7 14c0-4 10-4 10 0" />
        <path d="M9 8h6" />
      </svg>
    );
  }
  if (cuisine === "Biryani") {
    return (
      <svg {...common}>
        <path d="M5 11h14l-1.5 8h-11z" />
        <path d="M8 11c0-3 8-3 8 0" />
      </svg>
    );
  }
  if (cuisine === "Street Food") {
    return (
      <svg {...common}>
        <path d="M5 18h14" />
        <path d="M7 18V9l5-4 5 4v9" />
      </svg>
    );
  }
  if (cuisine === "Desserts") {
    return (
      <svg {...common}>
        <path d="M8 11h8l-1 8H9z" />
        <path d="M9 11c0-3 6-3 6 0" />
        <circle cx="12" cy="7" r="1.4" />
      </svg>
    );
  }
  if (cuisine === "Healthy") {
    return (
      <svg {...common}>
        <path d="M12 20c6-4 7-10 4-14-4 2-6 2-8 0-3 4-2 10 4 14z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 13c3-1 5 2 8 2s5-3 8-2" />
      <path d="M6 16c2.5 3 9.5 3 12 0" />
    </svg>
  );
}

async function loadHomeDishes(user: UserProfile): Promise<HomeDish[]> {
  const city = user.city?.trim();
  if (!city) return [];

  const params = new URLSearchParams({ city, orderable: "true" });
  const restaurants = normalizeRestaurants(await api(`/api/restaurants?${params.toString()}`));
  const open = restaurants.filter((restaurant) => restaurant.is_open !== false);
  const pool = open.length > 0 ? open : restaurants;

  const picked: HomeDish[] = [];
  const seen = new Set<string>();
  const menus = new Map<string, Dish[]>();
  const menuBudget = pool.slice(0, 10);

  await Promise.all(
    menuBudget.map(async (restaurant) => {
      try {
        const dishes = normalizeDishes(
          await api(`/api/restaurants/${encodeURIComponent(restaurant.id)}/menu`),
        );
        menus.set(restaurant.id, dishes);
      } catch {
        menus.set(restaurant.id, []);
      }
    }),
  );

  for (const restaurant of menuBudget) {
    if (picked.length >= DISH_TARGET) break;
    const dishes = menus.get(restaurant.id) ?? [];
    const match = dishes.find(
      (dish) => !seen.has(dish.id) && dishFitsProfile(dish, user.diet, user.allergens),
    );
    if (!match) continue;
    seen.add(match.id);
    picked.push({
      dish: match,
      restaurant,
      etaMinutes: restaurantEta(restaurant),
      photo: photoForDish(match.name, restaurant.cuisine),
    });
  }

  if (picked.length < DISH_TARGET) {
    for (const restaurant of menuBudget) {
      if (picked.length >= DISH_TARGET) break;
      const dishes = menus.get(restaurant.id) ?? [];
      for (const dish of dishes) {
        if (picked.length >= DISH_TARGET) break;
        if (seen.has(dish.id)) continue;
        if (!dishFitsProfile(dish, user.diet, user.allergens)) continue;
        seen.add(dish.id);
        picked.push({
          dish,
          restaurant,
          etaMinutes: restaurantEta(restaurant),
          photo: photoForDish(dish.name, restaurant.cuisine),
        });
      }
    }
  }

  return picked;
}

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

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
  const [heroFailed, setHeroFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    dishes: HomeDish[];
    error: string | null;
  } | null>(null);

  const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const total = cartTotal(cart);
  const cityLabel = user.city?.trim() || "Saved city";
  const allergenKey = (user.allergens ?? []).join(",");
  const requestKey = `${user.city ?? ""}|${user.diet ?? ""}|${allergenKey}|${reloadKey}`;
  const loading = !result || result.key !== requestKey;
  const dishes = useMemo(
    () => (result?.key === requestKey ? result.dishes : []),
    [result, requestKey],
  );
  const error = result?.key === requestKey ? result.error : null;
  const visibleDishes = useMemo(
    () => dishes.filter((item) => dishMatchesQuery(item, query)),
    [dishes, query],
  );

  useEffect(() => {
    let cancelled = false;
    void loadHomeDishes(user)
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
    // Reload when city, diet, allergens, or retry changes. The user object is read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const emptyMessage = useMemo(() => {
    if (!user.city?.trim()) return "Save a city in your profile to see kitchens for this table.";
    return `No orderable dishes came back for ${user.city}. Open the menu to try another kitchen.`;
  }, [user.city]);

  return (
    <section
      className="tg-home"
      style={{
        display: "grid",
        gap: 16,
        color: BROWN,
        fontFamily: FONT,
        background: CREAM,
        borderRadius: 28,
        padding: 14,
        boxShadow: "0 18px 40px rgb(58 36 24 / 14%)",
      }}
    >
      <style>{`
        .tg-home, .tg-home * { font-family: ${FONT}; box-sizing: border-box; }
        .tg-home button, .tg-home input { font-family: inherit; }
        .tg-home-search {
          display: grid; grid-template-columns: minmax(0, 1fr) 48px; gap: 8px; align-items: center;
        }
        .tg-home-search-field {
          display: flex; align-items: center; gap: 8px; min-height: 48px;
          background: ${CREAM_CARD}; border: 1px solid rgb(58 36 24 / 10%);
          border-radius: 999px; padding: 0 14px;
        }
        .tg-home-search-field input {
          flex: 1; min-width: 0; border: 0; outline: none; background: transparent;
          color: ${BROWN}; font-size: 15px; min-height: 44px;
        }
        .tg-home-hero {
          position: relative; overflow: hidden; border-radius: 24px; min-height: 210px;
          background: ${BROWN};
        }
        .tg-home-hero img, .tg-home-photo { width: 100%; height: 100%; object-fit: cover; display: block; }
        .tg-home-cats {
          display: flex; gap: 10px; overflow-x: auto; padding-bottom: 2px;
        }
        .tg-home-cat {
          flex: 0 0 auto; display: grid; justify-items: center; gap: 6px;
          background: transparent; border: 0; cursor: pointer; color: ${BROWN}; padding: 0;
        }
        .tg-home-cat-icon {
          width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center;
          background: ${CREAM_CARD}; border: 1px solid rgb(227 106 44 / 18%); color: ${TERRACOTTA};
        }
        .tg-home-picks { display: grid; gap: 12px; }
        .tg-home-card {
          background: ${CREAM_CARD}; border: 1px solid rgb(227 106 44 / 16%); border-radius: 20px;
        }
        .tg-home-photo-wrap {
          position: relative; height: 118px; overflow: hidden; border-radius: 16px 16px 0 0; background: ${CREAM};
        }
        .tg-home-add {
          width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer;
          background: ${SAFFRON}; color: ${CREAM}; font-size: 22px; font-weight: 700; line-height: 1;
        }
        .tg-home-btn {
          min-height: 44px; min-width: 44px; border-radius: 999px; padding: 0 16px;
          font-weight: 700; cursor: pointer; border: 1px solid transparent;
        }
        @media (max-width: 767px) {
          .tg-home-picks {
            display: flex; overflow-x: auto; gap: 12px; padding-bottom: 4px;
          }
          .tg-home-picks > article { flex: 0 0 168px; }
        }
        @media (min-width: 768px) {
          .tg-home { padding: 18px; }
          .tg-home-hero { min-height: 248px; }
          .tg-home-picks { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .tg-home-cats { justify-content: space-between; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tg-home, .tg-home * { animation: none !important; transition: none !important; }
        }
      `}</style>

      <div className="tg-home-search">
        <label className="tg-home-search-field">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" stroke={TERRACOTTA} strokeWidth="1.8" />
            <path d="M16 16.5 20 20.5" stroke={TERRACOTTA} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search dishes, kitchens…"
            aria-label="Search dishes already on this table"
          />
        </label>
        <button
          type="button"
          className="tg-home-btn"
          onClick={onOpenMenu}
          aria-label="Open the full menu"
          style={{
            ...tap,
            width: 48,
            padding: 0,
            background: CREAM_CARD,
            color: BROWN,
            borderColor: "rgb(58 36 24 / 12%)",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 8h14M8 12h11M6 16h12" stroke={BROWN} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="tg-home-hero">
        {!heroFailed ? (
          <img
            src="/food/table.jpg"
            alt=""
            onError={() => setHeroFailed(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(135deg, ${MUTED_SAFFRON}, ${TERRACOTTA} 55%, ${BROWN})`,
            }}
          />
        )}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, rgb(58 36 24 / 78%) 0%, rgb(58 36 24 / 42%) 58%, rgb(58 36 24 / 18%) 100%)",
          }}
        />
        <div style={{ position: "relative", zIndex: 1, padding: "22px 18px", color: CREAM, maxWidth: 280 }}>
          <p
            style={{
              margin: 0,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              fontSize: 12,
              fontWeight: 600,
              color: MUTED_SAFFRON,
            }}
          >
            Twiggy Genie
          </p>
          <h1
            style={{
              margin: "8px 0 8px",
              fontSize: "clamp(1.7rem, 4vw, 2.3rem)",
              lineHeight: 1.08,
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: CREAM,
            }}
          >
            {greeting}
            {user.name ? `, ${user.name}` : ""}
          </h1>
          <p style={{ margin: "0 0 14px", fontSize: 15, lineHeight: 1.4, color: CREAM }}>
            {cityLabel}. What should I bring to the table?
          </p>
          <button
            type="button"
            className="tg-home-btn"
            onClick={onOpenGenie}
            style={{ ...tap, background: SAFFRON, color: CREAM }}
          >
            Ask Genie
          </button>
        </div>
      </div>

      <div className="tg-home-cats" aria-label="Kitchen categories">
        {HOME_CATEGORIES.map((cuisine) => (
          <button
            key={cuisine}
            type="button"
            className="tg-home-cat"
            onClick={onOpenMenu}
            style={tap}
          >
            <span className="tg-home-cat-icon">
              <CategoryIcon cuisine={cuisine} />
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, maxWidth: 72, textAlign: "center", lineHeight: 1.2 }}>
              {cuisine}
            </span>
          </button>
        ))}
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 22, letterSpacing: "-0.03em" }}>Plates nearby</h2>
          <button
            type="button"
            onClick={onOpenMenu}
            style={{
              ...tap,
              background: "transparent",
              border: 0,
              color: TERRACOTTA,
              fontWeight: 700,
              cursor: "pointer",
              padding: "0 4px",
            }}
          >
            View all
          </button>
        </div>

        {loading ? (
          <p role="status" style={{ margin: "14px 0 0" }}>
            Looking through open kitchens in {cityLabel}…
          </p>
        ) : null}

        {error ? (
          <div role="alert" className="tg-home-card" style={{ marginTop: 12, padding: 14, display: "grid", gap: 10 }}>
            <p style={{ margin: 0 }}>
              The catalogue could not be loaded. {error} You can still open the menu or ask Genie.
            </p>
            <button
              type="button"
              className="tg-home-btn"
              onClick={() => setReloadKey((value) => value + 1)}
              style={{ ...tap, background: SAFFRON, color: CREAM, justifySelf: "start" }}
            >
              Retry
            </button>
          </div>
        ) : null}

        {!loading && !error && dishes.length === 0 ? (
          <div role="status" className="tg-home-card" style={{ marginTop: 12, padding: 14, display: "grid", gap: 10 }}>
            <p style={{ margin: 0 }}>{emptyMessage}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="tg-home-btn"
                onClick={() => setReloadKey((value) => value + 1)}
                style={{ ...tap, background: SAFFRON, color: CREAM }}
              >
                Retry
              </button>
              <button
                type="button"
                className="tg-home-btn"
                onClick={onOpenMenu}
                style={{
                  ...tap,
                  background: "transparent",
                  color: TERRACOTTA,
                  borderColor: "rgb(196 81 42 / 35%)",
                }}
              >
                Open menu
              </button>
            </div>
          </div>
        ) : null}

        {!loading && !error && dishes.length > 0 && visibleDishes.length === 0 ? (
          <div role="status" className="tg-home-card" style={{ marginTop: 12, padding: 14, display: "grid", gap: 10 }}>
            <p style={{ margin: 0 }}>
              No plates on this table match “{query.trim()}”. Open the menu to search every kitchen.
            </p>
            <button
              type="button"
              className="tg-home-btn"
              onClick={onOpenMenu}
              style={{ ...tap, background: SAFFRON, color: CREAM, justifySelf: "start" }}
            >
              Search the menu
            </button>
          </div>
        ) : null}

        {!loading && visibleDishes.length > 0 ? (
          <div className="tg-home-picks" style={{ marginTop: 12 }}>
            {visibleDishes.map((item) => (
              <article key={item.dish.id} className="tg-home-card" style={{ overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={onOpenMenu}
                  style={{
                    ...tap,
                    width: "100%",
                    padding: 0,
                    border: 0,
                    background: "transparent",
                    color: "inherit",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div className="tg-home-photo-wrap">
                    <FoodPhoto key={item.photo} src={item.photo} alt="" className="tg-home-photo" />
                  </div>
                  <div style={{ padding: "10px 12px 4px" }}>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 700, letterSpacing: "-0.03em" }}>
                      {item.dish.name}
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6A4634", lineHeight: 1.35 }}>
                      {item.restaurant.name}
                    </p>
                    <p style={{ margin: "6px 0 0", fontSize: 13, color: "#6A4634" }}>
                      {dietLabel(item.dish.veg_type)}
                      {" · "}
                      {typeof item.etaMinutes === "number" ? `ETA ${item.etaMinutes} min` : "ETA unavailable"}
                    </p>
                  </div>
                </button>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "4px 12px 12px",
                  }}
                >
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {typeof item.dish.price === "number" ? `₹${item.dish.price}` : "Price unavailable"}
                  </p>
                  <button
                    type="button"
                    className="tg-home-add"
                    onClick={onOpenMenu}
                    aria-label={`Open the menu to order ${item.dish.name}`}
                    style={tap}
                  >
                    +
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </div>

      {order ? (
        <button
          type="button"
          className="tg-home-btn"
          onClick={onTrack}
          style={{
            ...tap,
            background: "transparent",
            color: BROWN,
            borderColor: "rgb(58 36 24 / 22%)",
            justifySelf: "start",
          }}
        >
          Track order
        </button>
      ) : null}

      {cartCount > 0 ? (
        <button
          type="button"
          onClick={onOpenCart}
          style={{
            ...tap,
            width: "100%",
            padding: "12px 16px",
            textAlign: "left",
            cursor: "pointer",
            background: BROWN,
            color: CREAM,
            border: 0,
            borderRadius: 18,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <span style={{ fontWeight: 700 }}>
            Cart · {cartCount} {cartCount === 1 ? "item" : "items"}
          </span>
          <span style={{ fontWeight: 700, color: MUTED_SAFFRON }}>
            {typeof total === "number" ? `₹${total}` : "Total in cart"}
          </span>
        </button>
      ) : null}
    </section>
  );
}
