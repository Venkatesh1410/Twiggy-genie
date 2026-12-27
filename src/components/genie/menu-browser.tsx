"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, formatApiError, normalizeDishes, normalizeRestaurants } from "@/components/genie/api";
import { Rupee, VegMark } from "@/components/genie/dish-meta";
import { PlatedFood } from "@/components/genie/plated-food";
import { CUISINES, type Dish, type Restaurant } from "@/components/genie/types";

const MENU_CATEGORIES = CUISINES.filter((item) => item !== "Seafood");

const CREAM = "#F4EFE6";
const PAPER = "#FFF9F2";
const INK = "#241C17";
const CLAY = "#D4683A";
const DISH_FONT = 'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';
const UI_FONT = 'var(--font-outfit), Outfit, ui-sans-serif, sans-serif';

type MenuDish = Dish & {
  restaurant: Restaurant;
};

function dishVisible(dish: Dish, diet: string | undefined, allergens: string[] | undefined) {
  if (diet === "veg" && dish.veg_type !== "veg") return false;
  if (diet === "jain" && dish.jain_friendly !== true) return false;
  if (diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  const blocked = new Set((allergens ?? []).map((item) => item.toLowerCase()));
  return !(dish.allergens ?? []).some((allergen) => blocked.has(allergen.toLowerCase()));
}

function matchesQuery(item: MenuDish, query: string) {
  if (!query) return true;
  const haystack = [item.name, item.restaurant.name, item.restaurant.cuisine ?? ""]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function restaurantClosed(restaurant: Restaurant) {
  return restaurant.is_open === false;
}

function CategoryIcon({ label }: { label: string }) {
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
  const icons: Record<string, ReactNode> = {
    All: (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M8 12h8M12 8v8" />
      </svg>
    ),
    "South Indian": (
      <svg {...common}>
        <ellipse cx="12" cy="15" rx="8" ry="3.2" />
        <path d="M7 14.5c.8-4.5 9.2-4.5 10 0" />
        <path d="M9 11.5c.6-2 5.4-2 6 0" />
      </svg>
    ),
    "North Indian": (
      <svg {...common}>
        <path d="M5 17h14" />
        <path d="M7 17c.5-6 9.5-6 10 0" />
        <path d="M12 6v4" />
        <path d="M10 8h4" />
      </svg>
    ),
    Biryani: (
      <svg {...common}>
        <path d="M6 10h12v2H6z" />
        <path d="M7 12h10l-1 7H8l-1-7Z" />
        <path d="M9 8c1-2 5-2 6 0" />
      </svg>
    ),
    "Street Food": (
      <svg {...common}>
        <path d="M4 16h16" />
        <path d="M6 16c.4-5 11.6-5 12 0" />
        <circle cx="9" cy="12" r="1" />
        <circle cx="15" cy="12" r="1" />
      </svg>
    ),
    Chinese: (
      <svg {...common}>
        <path d="M4 9h16l-2.2 9H6.2L4 9Z" />
        <path d="M8 9c0-2.4 8-2.4 8 0" />
        <path d="M9 13h6" />
      </svg>
    ),
    Desserts: (
      <svg {...common}>
        <path d="M8 12h8l-.8 7H8.8L8 12Z" />
        <path d="M9 12c0-2.8 6-2.8 6 0" />
        <path d="M12 6.5v2.2" />
        <circle cx="12" cy="5.6" r="1.1" />
      </svg>
    ),
    Healthy: (
      <svg {...common}>
        <path d="M12 20c5.5-3.6 6.5-9.2 3.6-12.2-2.4 1.7-3.6 1.7-3.6 1.7s-1.2 0-3.6-1.7C5.5 10.8 6.5 16.4 12 20Z" />
        <path d="M12 9.5v7" />
      </svg>
    ),
  };
  return icons[label] ?? icons.All;
}

async function loadMenus(
  restaurants: Restaurant[],
  onBatch?: (dishes: MenuDish[]) => void,
) {
  const loaded: MenuDish[] = [];
  const failures: string[] = [];
  const queue = [...restaurants];

  async function worker() {
    while (queue.length > 0) {
      const restaurant = queue.shift();
      if (!restaurant) return;
      try {
        const body = await api(`/api/restaurants/${encodeURIComponent(restaurant.id)}/menu`);
        const menuRestaurant = normalizeRestaurants({ restaurants: [(body as { restaurant?: unknown }).restaurant] })[0];
        const kitchen = menuRestaurant
          ? { ...restaurant, ...menuRestaurant, eta: menuRestaurant.eta ?? restaurant.eta }
          : restaurant;
        const batch = normalizeDishes(body).map((dish) => ({ ...dish, restaurant: kitchen }));
        loaded.push(...batch);
        onBatch?.(batch);
      } catch (err) {
        failures.push(formatApiError(err, `GET /api/restaurants/${restaurant.id}/menu`));
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(10, restaurants.length) }, () => worker()));
  return { loaded, failures };
}

export function MenuBrowser({
  city,
  diet,
  allergens,
  disabled,
  onAdded,
  startCuisine = "",
}: {
  city?: string;
  diet?: string;
  allergens?: string[];
  disabled?: boolean;
  onAdded: () => void;
  startCuisine?: string;
}) {
  const initialCuisine = MENU_CATEGORIES.includes(startCuisine as (typeof MENU_CATEGORIES)[number])
    ? startCuisine
    : "";
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState(initialCuisine);
  const [catalogue, setCatalogue] = useState<MenuDish[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [apiHits, setApiHits] = useState<{ query: string; ids: string[] }>({ query: "", ids: [] });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setBusy(true);
      setLoaded(false);
      setError(null);
      const params = new URLSearchParams();
      if (city) params.set("city", city);
      if (cuisine) params.set("cuisine", cuisine);

      try {
        const restaurantBody = await api(`/api/restaurants?${params.toString()}`);
        const restaurants = normalizeRestaurants(restaurantBody);
        if (cancelled) return;
        setCatalogue([]);
        const { loaded: dishes, failures } = await loadMenus(restaurants, (batch) => {
          if (!cancelled) setCatalogue((current) => [...current, ...batch]);
        });
        if (cancelled) return;
        setCatalogue(dishes);
        setLoaded(true);
        if (failures.length > 0 && dishes.length === 0) {
          setError(failures[0] ?? "Menus could not be loaded.");
        } else if (failures.length > 0) {
          setError("Some menus could not be loaded.");
        }
      } catch (err) {
        if (cancelled) return;
        setCatalogue([]);
        setLoaded(true);
        setError(formatApiError(err, "GET /api/restaurants"));
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [city, cuisine, reloadKey]);

  useEffect(() => {
    const query = q.trim();
    if (!query) return;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (city) params.set("city", city);
      if (cuisine) params.set("cuisine", cuisine);
      params.set("q", query);
      void api(`/api/restaurants?${params.toString()}`)
        .then((body) => {
          if (cancelled) return;
          setApiHits({
            query,
            ids: normalizeRestaurants(body).map((restaurant) => restaurant.id),
          });
        })
        .catch(() => {
          if (cancelled) return;
          setApiHits({ query, ids: [] });
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [city, cuisine, q]);

  const visibleDishes = useMemo(() => {
    const query = q.trim().toLowerCase();
    const restaurantHits = new Set(apiHits.query === q.trim() ? apiHits.ids : []);
    return catalogue.filter((dish) => {
      if (!dishVisible(dish, diet, allergens)) return false;
      if (!query) return true;
      return matchesQuery(dish, query) || restaurantHits.has(dish.restaurant.id);
    });
  }, [catalogue, diet, allergens, q, apiHits]);

  async function addDish(dish: MenuDish) {
    if (restaurantClosed(dish.restaurant)) {
      setError(`${dish.restaurant.name} is closed.`);
      return;
    }
    setAddingId(dish.id);
    setError(null);
    try {
      await api("/api/cart", {
        method: "POST",
        body: JSON.stringify({ dish_id: dish.id, quantity: 1 }),
      });
      onAdded();
    } catch (err) {
      setError(formatApiError(err, "POST /api/cart"));
    } finally {
      setAddingId(null);
    }
  }

  const tap = {
    minHeight: 44,
    minWidth: 44,
    fontFamily: UI_FONT,
  } as const;

  return (
    <section
      className="twiggy-menu grid gap-4"
      style={{
        background: CREAM,
        color: INK,
        borderRadius: "1.35rem",
        padding: "1.15rem",
        fontFamily: UI_FONT,
      }}
    >
      <style>{`
        .twiggy-menu .twiggy-menu-grid {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 0.85rem;
        }
        .twiggy-menu .twiggy-menu-card {
          display: grid;
          grid-template-columns: 6.8rem minmax(0, 1fr);
          gap: 0.9rem;
          align-items: stretch;
        }
        .twiggy-menu .twiggy-menu-photo {
          min-height: 6.8rem;
        }
        .twiggy-menu input::placeholder {
          color: ${CLAY};
          opacity: 0.85;
        }
        @media (min-width: 768px) {
          .twiggy-menu .twiggy-menu-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .twiggy-menu .twiggy-menu-card {
            grid-template-columns: 1fr;
          }
          .twiggy-menu .twiggy-menu-photo {
            min-height: 11rem;
          }
        }
        @media (min-width: 1100px) {
          .twiggy-menu .twiggy-menu-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .twiggy-menu,
          .twiggy-menu * {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>

      <div className="grid gap-1">
        <h2
          style={{
            margin: 0,
            fontFamily: DISH_FONT,
            fontSize: "clamp(1.8rem, 5vw, 2.4rem)",
            lineHeight: 1.05,
            color: INK,
            fontWeight: 600,
          }}
        >
          Menu
        </h2>
        {city ? (
          <p style={{ margin: 0, color: CLAY, fontSize: "0.92rem", fontWeight: 600 }}>{city}</p>
        ) : null}
      </div>

      {disabled ? (
        <p style={{ margin: 0, fontSize: "0.95rem", color: INK }}>Log in to add dishes.</p>
      ) : null}

      {error ? (
        <div
          role="alert"
          style={{
            background: PAPER,
            border: `1px solid ${CLAY}`,
            borderRadius: "0.9rem",
            padding: "0.75rem 0.9rem",
            color: INK,
          }}
        >
          <p style={{ margin: 0 }}>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            style={{
              ...tap,
              marginTop: "0.6rem",
              border: "none",
              borderRadius: "999px",
              background: CLAY,
              color: PAPER,
              padding: "0 1rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      <label className="grid gap-1" htmlFor="menu-q" style={{ color: INK, fontWeight: 600, fontFamily: UI_FONT }}>
        Search
        <input
          id="menu-q"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={city ? `Search ${city}` : "Search dishes"}
          style={{
            ...tap,
            width: "100%",
            borderRadius: "999px",
            border: `1px solid ${CLAY}`,
            background: PAPER,
            color: INK,
            padding: "0 1rem",
            fontSize: "1rem",
            fontFamily: UI_FONT,
          }}
        />
      </label>

      <div
        aria-label="Categories"
        style={{
          display: "flex",
          gap: "0.7rem",
          overflowX: "auto",
          paddingBottom: "0.25rem",
        }}
      >
        {["", ...MENU_CATEGORIES].map((item) => {
          const selected = cuisine === item;
          const label = item || "All";
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => setCuisine(item)}
              style={{
                ...tap,
                display: "grid",
                justifyItems: "center",
                gap: "0.35rem",
                border: "none",
                background: "transparent",
                color: INK,
                padding: 0,
                cursor: "pointer",
                minWidth: 64,
                fontFamily: UI_FONT,
              }}
            >
              <span
                style={{
                  width: 52,
                  height: 52,
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: "999px",
                  display: "grid",
                  placeItems: "center",
                  background: selected ? CLAY : PAPER,
                  color: selected ? PAPER : CLAY,
                  border: selected ? "none" : `1px solid ${CLAY}`,
                }}
              >
                <CategoryIcon label={label} />
              </span>
              <span style={{ fontSize: "0.72rem", fontWeight: 700, whiteSpace: "nowrap", fontFamily: UI_FONT }}>
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {busy && visibleDishes.length === 0 ? (
        <p role="status" style={{ margin: 0, color: INK }}>
          Loading…
        </p>
      ) : null}

      {!busy && loaded && visibleDishes.length === 0 && !error ? (
        <p role="status" style={{ margin: 0, color: INK }}>
          No dishes found.
        </p>
      ) : null}

      <ul className="twiggy-menu-grid">
        {visibleDishes.map((dish) => {
          const closed = restaurantClosed(dish.restaurant);
          const eta = dish.restaurant.eta;
          return (
            <li
              key={dish.id}
              className="twiggy-menu-card"
              style={{
                background: PAPER,
                border: `1px solid color-mix(in srgb, ${CLAY} 28%, ${CREAM})`,
                borderRadius: "1.15rem",
                padding: "0.7rem",
              }}
            >
              <div className="twiggy-menu-photo">
                <PlatedFood id={dish.id} name={dish.name} size="lg" />
              </div>
              <div style={{ display: "grid", gap: "0.4rem", alignContent: "center", minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.7rem" }}>
                  <p
                    style={{
                      margin: 0,
                      fontFamily: DISH_FONT,
                      fontSize: "1.18rem",
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: INK,
                    }}
                  >
                    {dish.name}
                  </p>
                  <p style={{ margin: 0, whiteSpace: "nowrap", fontFamily: UI_FONT }}>
                    <Rupee value={dish.price} />
                  </p>
                </div>
                <p style={{ margin: 0, fontSize: "0.88rem", color: INK, opacity: 0.82, fontFamily: UI_FONT }}>
                  {dish.restaurant.name}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
                  <VegMark vegType={dish.veg_type} />
                  {typeof eta === "number" ? (
                    <span style={{ fontSize: "0.78rem", color: INK, fontFamily: UI_FONT }}>ETA {eta} min</span>
                  ) : (
                    <span style={{ fontSize: "0.78rem", color: INK, fontFamily: UI_FONT }}>ETA n/a</span>
                  )}
                  {closed ? (
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        color: PAPER,
                        background: CLAY,
                        borderRadius: "999px",
                        padding: "0.12rem 0.55rem",
                        fontFamily: UI_FONT,
                      }}
                    >
                      Closed
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={disabled || closed || addingId === dish.id}
                  onClick={() => void addDish(dish)}
                  style={{
                    ...tap,
                    width: "100%",
                    border: "none",
                    borderRadius: "0.85rem",
                    background: closed || disabled ? "#CDBFB3" : CLAY,
                    color: closed || disabled ? INK : PAPER,
                    fontWeight: 700,
                    fontFamily: UI_FONT,
                    cursor: disabled || closed ? "not-allowed" : "pointer",
                  }}
                >
                  {closed ? "Kitchen closed" : addingId === dish.id ? "Adding…" : "Add"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
