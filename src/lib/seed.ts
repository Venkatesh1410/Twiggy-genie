import { readFileSync } from "node:fs";
import path from "node:path";
import { query, transaction } from "./db";
import type { Dish, Restaurant } from "./types";

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(process.cwd(), "data", file), "utf8")) as T;
}

export async function seedCatalogue(): Promise<{ restaurants: number; dishes: number }> {
  const restaurants = loadJson<Restaurant[]>("restaurants.json");
  const dishes = loadJson<Dish[]>("dishes.json");

  await transaction(async (tx) => {
    for (const restaurant of restaurants) {
      await tx.query(
        `INSERT INTO restaurants (
           id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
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
        [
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
        ],
      );
    }

    for (const dish of dishes) {
      await tx.query(
        `INSERT INTO dishes (
           id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)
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
        [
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
        ],
      );
    }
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
  const restaurants = await query<{ count: string | number }>(`SELECT COUNT(*)::int AS count FROM restaurants`);
  const dishes = await query<{ count: string | number }>(`SELECT COUNT(*)::int AS count FROM dishes`);
  return {
    restaurants: Number(restaurants.rows[0]?.count ?? 0),
    dishes: Number(dishes.rows[0]?.count ?? 0),
  };
}
