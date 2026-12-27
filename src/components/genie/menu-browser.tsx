"use client";

import { useEffect, useMemo, useState } from "react";
import { api, formatApiError, normalizeDishes, normalizeRestaurants } from "@/components/genie/api";
import { Rupee, VegMark } from "@/components/genie/dish-meta";
import { PlatedFood } from "@/components/genie/plated-food";
import { CUISINES, type Dish, type Restaurant } from "@/components/genie/types";

const MENU_CATEGORIES = CUISINES.filter((item) => item !== "Seafood");

const ROOM = "#161311";
const GLASS = "rgb(32 27 23 / 72%)";
const IVORY = "#F4EFE6";
const STONE = "#C9B8A6";
const AMBER = "#E8A15A";
const AMBER_INK = "#241C17";
const WARM_LINE = "rgb(214 168 112 / 34%)";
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
        background: `radial-gradient(120% 80% at 10% 0%, #2A221C 0%, ${ROOM} 52%, #100E0C 100%)`,
        color: IVORY,
        borderRadius: "1.6rem",
        padding: "1.15rem",
        fontFamily: UI_FONT,
        border: `1px solid ${WARM_LINE}`,
        boxShadow: "inset 0 1px 0 rgb(244 239 230 / 6%)",
      }}
    >
      <style>{`
        .twiggy-menu .twiggy-menu-grid {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 1rem;
        }
        .twiggy-menu .twiggy-menu-card {
          display: grid;
          grid-template-columns: 1fr;
          gap: 0.85rem;
          align-items: stretch;
        }
        .twiggy-menu .twiggy-menu-photo {
          min-height: 11.5rem;
        }
        @media (max-width: 767px) {
          .twiggy-menu .twiggy-menu-photo {
            min-height: 9.25rem;
          }
          .twiggy-menu {
            padding-bottom: 2.6rem;
          }
          .twiggy-menu .twiggy-menu-card button {
            scroll-margin-bottom: 7.2rem;
          }
        }
        .twiggy-menu input::placeholder {
          color: ${STONE};
          opacity: 1;
        }
        .twiggy-menu .twiggy-menu-chips {
          display: flex;
          gap: 0.55rem;
          overflow-x: auto;
          padding-bottom: 0.2rem;
          -webkit-overflow-scrolling: touch;
        }
        @media (min-width: 768px) {
          .twiggy-menu .twiggy-menu-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .twiggy-menu .twiggy-menu-photo {
            min-height: 12.5rem;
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
            fontSize: "clamp(1.9rem, 5vw, 2.55rem)",
            lineHeight: 1.05,
            color: IVORY,
            fontWeight: 600,
          }}
        >
          Menu
        </h2>
        {city ? (
          <p style={{ margin: 0, color: STONE, fontSize: "1rem", fontWeight: 600, fontFamily: UI_FONT }}>{city}</p>
        ) : null}
      </div>

      {disabled ? (
        <p style={{ margin: 0, fontSize: "1rem", color: IVORY, fontFamily: UI_FONT }}>Log in to add dishes.</p>
      ) : null}

      {error ? (
        <div
          role="alert"
          style={{
            background: GLASS,
            border: `1px solid ${AMBER}`,
            borderRadius: "1.15rem",
            padding: "0.85rem 1rem",
            color: IVORY,
            backdropFilter: "blur(16px)",
          }}
        >
          <p style={{ margin: 0, fontFamily: UI_FONT }}>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            style={{
              ...tap,
              marginTop: "0.7rem",
              border: "none",
              borderRadius: "999px",
              background: AMBER,
              color: AMBER_INK,
              padding: "0 1.1rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      <label className="grid gap-1.5" htmlFor="menu-q" style={{ color: IVORY, fontWeight: 600, fontFamily: UI_FONT, fontSize: "1rem" }}>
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
            border: `1px solid ${WARM_LINE}`,
            background: GLASS,
            color: IVORY,
            padding: "0 1.05rem",
            fontSize: "1rem",
            fontFamily: UI_FONT,
            backdropFilter: "blur(16px)",
          }}
        />
      </label>

      <div className="twiggy-menu-chips" aria-label="Categories">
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
                flex: "0 0 auto",
                borderRadius: "999px",
                border: selected ? "none" : `1px solid ${WARM_LINE}`,
                background: selected ? AMBER : GLASS,
                color: selected ? AMBER_INK : IVORY,
                padding: "0 1rem",
                fontWeight: 700,
                fontSize: "0.95rem",
                fontFamily: UI_FONT,
                cursor: "pointer",
                whiteSpace: "nowrap",
                backdropFilter: "blur(14px)",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {busy && visibleDishes.length === 0 ? (
        <p role="status" style={{ margin: 0, color: IVORY, fontFamily: UI_FONT, fontSize: "1rem" }}>
          Loading…
        </p>
      ) : null}

      {!busy && loaded && visibleDishes.length === 0 && !error ? (
        <p role="status" style={{ margin: 0, color: IVORY, fontFamily: UI_FONT, fontSize: "1rem" }}>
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
                background: GLASS,
                border: `1px solid ${WARM_LINE}`,
                borderRadius: "1.45rem",
                padding: "0.75rem",
                backdropFilter: "blur(18px)",
                boxShadow: "0 18px 40px rgb(0 0 0 / 28%)",
              }}
            >
              <div className="twiggy-menu-photo">
                <PlatedFood id={dish.id} name={dish.name} size="lg" />
              </div>
              <div style={{ display: "grid", gap: "0.5rem", alignContent: "start", minWidth: 0, padding: "0 0.2rem 0.15rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.7rem", alignItems: "start" }}>
                  <p
                    style={{
                      margin: 0,
                      fontFamily: DISH_FONT,
                      fontSize: "1.28rem",
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: IVORY,
                    }}
                  >
                    {dish.name}
                  </p>
                  <p style={{ margin: 0, whiteSpace: "nowrap", fontFamily: UI_FONT }}>
                    <Rupee value={dish.price} />
                  </p>
                </div>
                <p style={{ margin: 0, fontSize: "0.98rem", color: STONE, fontFamily: UI_FONT, fontWeight: 500 }}>
                  {dish.restaurant.name}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center", color: IVORY }}>
                  <VegMark vegType={dish.veg_type} />
                  {typeof eta === "number" ? (
                    <span style={{ fontSize: "0.95rem", color: STONE, fontFamily: UI_FONT, fontWeight: 600 }}>
                      ETA {eta} min
                    </span>
                  ) : (
                    <span style={{ fontSize: "0.95rem", color: STONE, fontFamily: UI_FONT, fontWeight: 600 }}>
                      ETA n/a
                    </span>
                  )}
                  {closed ? (
                    <span
                      style={{
                        fontSize: "0.9rem",
                        fontWeight: 700,
                        color: AMBER_INK,
                        background: AMBER,
                        borderRadius: "999px",
                        padding: "0.2rem 0.65rem",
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
                    borderRadius: "1rem",
                    background: closed || disabled ? "rgb(201 184 166 / 28%)" : AMBER,
                    color: closed || disabled ? IVORY : AMBER_INK,
                    fontWeight: 700,
                    fontSize: "1rem",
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
