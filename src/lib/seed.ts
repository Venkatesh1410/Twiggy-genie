import { readFileSync } from "node:fs";
import path from "node:path";
import { query, transaction, type SqlClient } from "./db";
import type { Dish, Restaurant } from "./types";

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(process.cwd(), "data", file), "utf8")) as T;
}

async function catalogueReady(): Promise<boolean> {
  const counts = await catalogueCounts();
  if (counts.restaurants !== 120 || counts.dishes !== 3000) return false;
  const demo = await query(`SELECT id FROM users WHERE email = $1`, ["demo@twiggy.local"]);
  return Boolean(demo.rows[0]);
}

async function insertRestaurants(tx: SqlClient, restaurants: Restaurant[]): Promise<void> {
  const values: unknown[] = [];
  const rows = restaurants.map((restaurant, index) => {
    const offset = index * 11;
    values.push(
      restaurant.id,
      restaurant.name,
      restaurant.city,
      restaurant.cuisine,
      restaurant.description,
      restaurant.lat,
      restaurant.lng,
      restaurant.rating,
      restaurant.open_hours,
      restaurant.is_open,
      restaurant.price_band,
    );
    return `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7},$${offset + 8},$${offset + 9},$${offset + 10},$${offset + 11})`;
  });
  await tx.query(
    `INSERT INTO restaurants (
       id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
     ) VALUES ${rows.join(",")}
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       city = EXCLUDED.city,
       cuisine = EXCLUDED.cuisine,
       description = EXCLUDED.description,
       lat = EXCLUDED.lat,
       lng = EXCLUDED.lng,
       rating = EXCLUDED.rating,
       open_hours = EXCLUDED.open_hours,
       is_open = EXCLUDED.is_open,
       price_band = EXCLUDED.price_band`,
    values,
  );
}

async function insertDishes(tx: SqlClient, dishes: Dish[]): Promise<void> {
  const batchSize = 150;
  for (let start = 0; start < dishes.length; start += batchSize) {
    const batch = dishes.slice(start, start + batchSize);
    const values: unknown[] = [];
    const rows = batch.map((dish, index) => {
      const offset = index * 10;
      values.push(
        dish.id,
        dish.restaurant_id,
        dish.name,
        dish.veg_type,
        dish.jain_friendly,
        dish.spice_level,
        JSON.stringify(dish.allergens ?? []),
        dish.price,
        dish.prep_minutes,
        dish.rating,
      );
      return `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7}::jsonb,$${offset + 8},$${offset + 9},$${offset + 10})`;
    });
    await tx.query(
      `INSERT INTO dishes (
         id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
       ) VALUES ${rows.join(",")}
       ON CONFLICT (id) DO UPDATE SET
         restaurant_id = EXCLUDED.restaurant_id,
         name = EXCLUDED.name,
         veg_type = EXCLUDED.veg_type,
         jain_friendly = EXCLUDED.jain_friendly,
         spice_level = EXCLUDED.spice_level,
         allergens = EXCLUDED.allergens,
         price = EXCLUDED.price,
         prep_minutes = EXCLUDED.prep_minutes,
         rating = EXCLUDED.rating`,
      values,
    );
  }
}

export async function seedCatalogue(): Promise<{ restaurants: number; dishes: number }> {
  if (await catalogueReady()) return catalogueCounts();

  const restaurants = loadJson<Restaurant[]>("restaurants.json");
  const dishes = loadJson<Dish[]>("dishes.json");

  await transaction(async (tx) => {
    await tx.query(`SELECT pg_advisory_xact_lock(7272741)`);
    await insertRestaurants(tx, restaurants);
    await insertDishes(tx, dishes);
  });

  await seedDemoUser();
  return catalogueCounts();
}

async function seedDemoUser(): Promise<void> {
  const existing = await query(`SELECT id FROM users WHERE email = $1`, ["demo@twiggy.local"]);
  if (existing.rows[0]) return;
  const { signup } = await import("./auth");
  await signup({
    email: "demo@twiggy.local",
    password: "twiggy-demo",
    name: "Demo diner",
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 400,
  });
}

export async function catalogueCounts(): Promise<{ restaurants: number; dishes: number }> {
  const result = await query<{ restaurants: string | number; dishes: string | number }>(
    `SELECT
       (SELECT COUNT(*)::int FROM restaurants) AS restaurants,
       (SELECT COUNT(*)::int FROM dishes) AS dishes`,
  );
  return {
    restaurants: Number(result.rows[0]?.restaurants ?? 0),
    dishes: Number(result.rows[0]?.dishes ?? 0),
  };
}
