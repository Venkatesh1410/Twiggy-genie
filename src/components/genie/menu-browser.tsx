"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, formatApiError, normalizeDishes, normalizeRestaurants } from "@/components/genie/api";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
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
}: {
  city?: string;
  diet?: string;
  allergens?: string[];
  disabled?: boolean;
  onAdded: () => void;
}) {
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [veg, setVeg] = useState(true);
  const [maxPrice, setMaxPrice] = useState("300");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search() {
    setBusy(true);
    setError(null);
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (cuisine) params.set("cuisine", cuisine);
    if (veg) params.set("veg", "true");
    if (maxPrice) params.set("max_price", maxPrice);
    if (q) params.set("q", q);
    try {
      const body = await api(`/api/restaurants?${params.toString()}`);
      setRestaurants(normalizeRestaurants(body));
    } catch (err) {
      setRestaurants([]);
      setError(formatApiError(err, "GET /api/restaurants"));
    } finally {
      setBusy(false);
    }
  }

  async function openMenu(restaurant: Restaurant) {
    setSelected(restaurant);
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

  return (
    <Card className="twiggy-panel">
      <CardHeader>
        <p className="twiggy-kicker">Fallback</p>
        <CardTitle className="font-heading text-3xl">Order from the menu</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {disabled ? (
          <p className="text-sm text-muted-foreground">Log in to browse kitchens and add dishes.</p>
        ) : null}
        {error ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        ) : null}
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
            <Label htmlFor="menu-cuisine">Cuisine</Label>
            <select
              id="menu-cuisine"
              className="twiggy-select"
              value={cuisine}
              onChange={(event) => setCuisine(event.target.value)}
            >
              <option value="">Any cuisine</option>
              {CUISINES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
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
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">
                {selected.name} · {selected.id}
              </p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
                Back to list
              </Button>
            </div>
            {dishes.filter((dish) => dishVisible(dish, diet, allergens, veg)).length === 0 && !error ? (
              <p className="text-sm text-muted-foreground">No dishes on this menu match the current diet and allergens.</p>
            ) : null}
            <ul className="grid max-h-72 gap-2 overflow-y-auto">
              {dishes.filter((dish) => dishVisible(dish, diet, allergens, veg)).map((dish) => (
                <li key={dish.id} className="border border-[#A7793D]/20 bg-card/80 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-heading text-xl leading-tight">{dish.name}</p>
                      <p className="text-xs text-muted-foreground">{dish.id}</p>
                    </div>
                    <p className="font-medium">
                      <Rupee value={dish.price} />
                    </p>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <VegMark vegType={dish.veg_type} />
                    {dish.jain_friendly ? <span className="text-xs">Jain-friendly</span> : null}
                    {typeof dish.spice_level === "number" ? (
                      <span className="text-xs">Spice {dish.spice_level}</span>
                    ) : null}
                    {typeof dish.prep_minutes === "number" ? (
                      <span className="text-xs">{dish.prep_minutes} min prep</span>
                    ) : null}
                  </div>
                  <div className="mt-1">
                    <AllergenChips allergens={dish.allergens} />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-2"
                    disabled={disabled || busy}
                    onClick={() => void addDish(dish)}
                  >
                    Add to cart
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ul className="grid max-h-72 gap-2 overflow-y-auto">
            {!busy && restaurants.length === 0 && !error ? (
              <li className="text-sm">
                No kitchens listed yet. Search by dish, cuisine, or price to load the menu fallback.
              </li>
            ) : null}
            {restaurants.map((restaurant) => (
              <li key={restaurant.id}>
                <button
                  type="button"
                  className="w-full border border-[#A7793D]/20 bg-card/80 p-3 text-left"
                  onClick={() => void openMenu(restaurant)}
                  disabled={disabled || busy}
                >
                  <p className="font-medium">
                    {restaurant.name} · {restaurant.id}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {restaurant.cuisine ?? "Kitchen"}
                    {restaurant.city ? ` · ${restaurant.city}` : ""}
                    {typeof restaurant.rating === "number" ? ` · ${restaurant.rating}★` : ""}
                    {restaurant.is_open === false ? " · Closed" : ""}
                    {typeof restaurant.eta === "number" ? ` · ETA ${restaurant.eta} min` : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
