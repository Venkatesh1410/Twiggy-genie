"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, formatApiError, normalizeDishes, normalizeRestaurants } from "@/components/genie/api";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
import { PlatedFood } from "@/components/genie/plated-food";
import { CUISINES, type Dish, type Restaurant } from "@/components/genie/types";

function dishVisible(
  dish: Dish,
  diet: string | undefined,
  allergens: string[] | undefined,
  vegOnly: boolean,
) {
  if (vegOnly && dish.veg_type !== "veg") return false;
  if (diet === "veg" && dish.veg_type !== "veg") return false;
  if (diet === "jain" && dish.jain_friendly !== true) return false;
  if (diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  const blocked = new Set((allergens ?? []).map((item) => item.toLowerCase()));
  return !(dish.allergens ?? []).some((allergen) => blocked.has(allergen.toLowerCase()));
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
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState(startCuisine);
  const [veg, setVeg] = useState(diet === "veg" || diet === "jain");
  const [maxPrice, setMaxPrice] = useState("300");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [detail, setDetail] = useState<Dish | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  async function search(nextCuisine = cuisine) {
    setBusy(true);
    setError(null);
    setDetail(null);
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (nextCuisine) params.set("cuisine", nextCuisine);
    if (veg) params.set("veg", "true");
    if (maxPrice) params.set("max_price", maxPrice);
    if (q) params.set("q", q);
    try {
      const body = await api(`/api/restaurants?${params.toString()}`);
      setRestaurants(normalizeRestaurants(body));
      setSearched(true);
    } catch (err) {
      setRestaurants([]);
      setError(formatApiError(err, "GET /api/restaurants"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (disabled) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (startCuisine) params.set("cuisine", startCuisine);
    if (veg) params.set("veg", "true");
    if (maxPrice) params.set("max_price", maxPrice);
    void api(`/api/restaurants?${params.toString()}`)
      .then((body) => {
        if (cancelled) return;
        setRestaurants(normalizeRestaurants(body));
        setSearched(true);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRestaurants([]);
        setError(formatApiError(err, "GET /api/restaurants"));
      });
    return () => {
      cancelled = true;
    };
    // Mood taps must not retrigger this search. Diet and allergens stay on the saved profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, city, startCuisine]);

  async function openMenu(restaurant: Restaurant) {
    setSelected(restaurant);
    setDetail(null);
    setBusy(true);
    setError(null);
    try {
      const body = await api(`/api/restaurants/${encodeURIComponent(restaurant.id)}/menu`);
      setDishes(normalizeDishes(body));
    } catch (err) {
      setDishes([]);
      setError(formatApiError(err, `GET /api/restaurants/${restaurant.id}/menu`));
    } finally {
      setBusy(false);
    }
  }

  async function addDish(dish: Dish) {
    setBusy(true);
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
      setBusy(false);
    }
  }

  const visibleDishes = dishes.filter((dish) => dishVisible(dish, diet, allergens, veg));

  return (
    <Card className="twiggy-panel">
      <CardHeader>
        <p className="twiggy-kicker">Menu</p>
        <CardTitle className="text-3xl font-bold tracking-tight text-white">
          {detail ? detail.name : selected ? selected.name : "Browse kitchens"}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {disabled ? (
          <p className="text-sm text-muted-foreground">Log in to browse kitchens and add dishes.</p>
        ) : null}
        {error ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
            {error} Retry the search, or open another kitchen.
          </p>
        ) : null}
        {detail && selected ? (
          <div className="grid gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetail(null)}
            >
              Back to menu
            </Button>
            <PlatedFood name={detail.name} size="lg" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-2xl font-bold tracking-tight text-white">{detail.name}</p>
                <p className="text-sm text-muted-foreground">
                  {selected.name}
                  {selected.cuisine ? ` · ${selected.cuisine}` : ""}
                </p>
              </div>
              <p className="text-xl font-semibold text-white">
                <Rupee value={detail.price} />
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <VegMark vegType={detail.veg_type} />
              {detail.jain_friendly ? <span className="text-xs text-muted-foreground">Jain-friendly</span> : null}
              {typeof detail.spice_level === "number" ? (
                <span className="text-xs text-muted-foreground">Spice {detail.spice_level}</span>
              ) : null}
              {typeof detail.prep_minutes === "number" ? (
                <span className="text-xs text-muted-foreground">{detail.prep_minutes} min prep</span>
              ) : null}
              {typeof selected.eta === "number" ? (
                <span className="text-xs text-muted-foreground">Kitchen ETA {selected.eta} min</span>
              ) : null}
            </div>
            <AllergenChips allergens={detail.allergens} />
            <p className="text-sm text-muted-foreground">
              This plate uses the real dish name. The catalogue has no dish photo, so the plated
              treatment stays the same for every item.
            </p>
            <Button
              type="button"
              className="h-12"
              disabled={disabled || busy}
              onClick={() => void addDish(detail)}
            >
              Add to cart
            </Button>
          </div>
        ) : (
          <>
            <div className="twiggy-category-row" aria-label="Categories">
              <Button
                type="button"
                size="sm"
                variant={cuisine === "" ? "default" : "outline"}
                onClick={() => {
                  setCuisine("");
                  setSelected(null);
                  void search("");
                }}
                disabled={disabled || busy}
              >
                All
              </Button>
              {CUISINES.map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={cuisine === item ? "default" : "outline"}
                  onClick={() => {
                    setCuisine(item);
                    setSelected(null);
                    void search(item);
                  }}
                  disabled={disabled || busy}
                >
                  {item}
                </Button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="menu-q">Search</Label>
                <Input
                  id="menu-q"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder="Dosa, chaat, biryani"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="menu-price">Max dish price (₹)</Label>
                <Input
                  id="menu-price"
                  type="number"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                />
              </div>
              <label className="flex items-end gap-2 pb-1 text-sm">
                <input type="checkbox" checked={veg} onChange={(event) => setVeg(event.target.checked)} />
                Veg only
              </label>
            </div>
            <Button type="button" className="h-11" onClick={() => void search()} disabled={disabled || busy}>
              Find restaurants
            </Button>
            {busy && restaurants.length === 0 && !selected && !error ? (
              <p className="text-sm" role="status">
                Looking through open kitchens…
              </p>
            ) : null}
            {selected ? (
              <div className="grid gap-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-white">
                    {selected.name}
                    {typeof selected.eta === "number" ? ` · ETA ${selected.eta} min` : ""}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelected(null);
                      setDetail(null);
                    }}
                  >
                    Back to list
                  </Button>
                </div>
                {visibleDishes.length === 0 && !error ? (
                  <p className="text-sm text-muted-foreground">
                    No dishes on this menu match the current diet and allergens.
                  </p>
                ) : null}
                <ul className="twiggy-menu-grid">
                  {visibleDishes.map((dish) => (
                    <li key={dish.id} className="rounded-[1.2rem] border border-[#E0B15A]/20 bg-[#1C1C1C] p-3">
                      <button
                        type="button"
                        className="grid w-full gap-3 text-left"
                        onClick={() => setDetail(dish)}
                      >
                        <PlatedFood name={dish.name} />
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-lg font-bold leading-tight tracking-tight text-white">{dish.name}</p>
                            <p className="text-xs text-muted-foreground">{selected.name}</p>
                          </div>
                          <p className="font-semibold text-white">
                            <Rupee value={dish.price} />
                          </p>
                        </div>
                      </button>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <VegMark vegType={dish.veg_type} />
                        {dish.jain_friendly ? <span className="text-xs text-muted-foreground">Jain-friendly</span> : null}
                        {typeof dish.spice_level === "number" ? (
                          <span className="text-xs text-muted-foreground">Spice {dish.spice_level}</span>
                        ) : null}
                        {typeof dish.prep_minutes === "number" ? (
                          <span className="text-xs text-muted-foreground">{dish.prep_minutes} min prep</span>
                        ) : null}
                      </div>
                      <div className="mt-2">
                        <AllergenChips allergens={dish.allergens} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setDetail(dish)}
                        >
                          Dish detail
                        </Button>
                        <Button
                          type="button"
                          disabled={disabled || busy}
                          onClick={() => void addDish(dish)}
                        >
                          Add to cart
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ul className="twiggy-home-grid">
                {!busy && searched && restaurants.length === 0 && !error ? (
                  <li className="text-sm text-muted-foreground">
                    No kitchens matched this search. Try another dish, cuisine, or price.
                  </li>
                ) : null}
                {!busy && !searched && restaurants.length === 0 && !error ? (
                  <li className="text-sm text-muted-foreground">
                    Search by dish, cuisine, or price to load kitchens.
                  </li>
                ) : null}
                {restaurants.map((restaurant) => (
                  <li key={restaurant.id}>
                    <button
                      type="button"
                      className="grid w-full gap-3 rounded-[1.2rem] border border-[#E0B15A]/20 bg-[#1C1C1C] p-3 text-left"
                      onClick={() => void openMenu(restaurant)}
                      disabled={disabled || busy}
                    >
                      <PlatedFood name={restaurant.name} />
                      <div>
                        <p className="text-lg font-bold tracking-tight text-white">{restaurant.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {restaurant.cuisine ?? "Kitchen"}
                          {restaurant.city ? ` · ${restaurant.city}` : ""}
                          {typeof restaurant.rating === "number" ? ` · ${restaurant.rating}★` : ""}
                          {restaurant.is_open === false ? " · Closed" : ""}
                          {typeof restaurant.eta === "number" ? ` · ETA ${restaurant.eta} min` : ""}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
