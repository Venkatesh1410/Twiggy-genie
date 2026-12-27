import { getMenu, searchRestaurants } from "./commerce";
import { canonicalCity, cityDefaultPin } from "./eta";
import { dishAllowed } from "./guardrails";
import type { UserProfile } from "./types";

export type MealSlot = "breakfast" | "lunch" | "evening" | "late night";

export type Suggestion = {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  price: number;
  veg_type: string;
  spice_level: number;
};

export type SuggestionSet = {
  slot: MealSlot;
  hour_ist: number;
  weather: { label: string; temperature_c: number | null } | null;
  dishes: Suggestion[];
};

const SLOT_WORDS: Record<MealSlot, RegExp> = {
  breakfast: /\b(idli|dosa|poha|upma|uttapam|pongal|paratha)\b/i,
  lunch: /\b(thali|biryani|rice|meal|curry|roti)\b/i,
  evening: /\b(chaat|pani puri|sandwich|pakora|samosa|bhel|curry|biryani|roti|naan|thali|paneer|dal)\b/i,
  "late night": /\b(dosa|maggi|roll|fried rice|noodle)\b/i,
};

const CITY_TIMEZONES: Record<string, string> = {
  Bengaluru: "Asia/Kolkata",
  Mumbai: "Asia/Kolkata",
  Delhi: "Asia/Kolkata",
  Hyderabad: "Asia/Kolkata",
  Chennai: "Asia/Kolkata",
  Pune: "Asia/Kolkata",
};

export function cityTimeZone(city?: string | null): string {
  const canonical = canonicalCity(city);
  if (canonical && CITY_TIMEZONES[canonical]) return CITY_TIMEZONES[canonical];
  return "Asia/Kolkata";
}

export function cityHour(city: string | null | undefined, now = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    hourCycle: "h23",
    timeZone: cityTimeZone(city),
  }).format(now);
  return Number(hour);
}

export function istHour(now = new Date()): number {
  return cityHour(null, now);
}

export function mealSlot(hour: number): MealSlot {
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 23) return "evening";
  return "late night";
}

export function isSuggestionRequest(text: string): boolean {
  return /^(i'?m hungry|i am hungry|what do you recommend|suggest something|hungry)\??$/i.test(text.trim());
}

async function readWeather(city: string | null): Promise<SuggestionSet["weather"]> {
  const pin = cityDefaultPin(city);
  if (!pin) return null;
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(pin.lat));
    url.searchParams.set("longitude", String(pin.lng));
    url.searchParams.set("current", "temperature_2m,precipitation,weather_code");
    const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; weather_code?: number };
    };
    const temp = body.current?.temperature_2m;
    const rain = body.current?.precipitation ?? 0;
    const code = body.current?.weather_code ?? 0;
    let label = "Clear";
    if (rain > 0 || code >= 51) label = "Rain";
    else if (typeof temp === "number" && temp >= 32) label = "Hot";
    else if (typeof temp === "number" && temp <= 16) label = "Cold";
    return { label, temperature_c: typeof temp === "number" ? temp : null };
  } catch {
    return null;
  }
}

function weatherBoost(dish: { name: string }, weather: SuggestionSet["weather"]): number {
  if (!weather) return 0;
  const name = dish.name.toLowerCase();
  if (weather.label === "Rain" && /\b(pakora|chai|soup|bhaji)\b/.test(name)) return 8;
  if (weather.label === "Hot" && /\b(lassi|chaas|juice|salad|curd)\b/.test(name)) return 8;
  if (weather.label === "Cold" && /\b(soup|chai|coffee|stew)\b/.test(name)) return 8;
  return 0;
}

export async function suggestDishes(user: UserProfile, now = new Date()): Promise<SuggestionSet> {
  const hour = cityHour(user.city, now);
  const slot = mealSlot(hour);
  const [weather, restaurants] = await Promise.all([
    readWeather(user.city),
    searchRestaurants(
      { city: user.city, orderable: true, veg: user.diet === "veg" || user.diet === "jain" },
      user,
    ),
  ]);
  const ranked: Array<Suggestion & { score: number }> = [];
  const menus = await Promise.all(restaurants.slice(0, 12).map((restaurant) => getMenu(restaurant.id, user)));
  for (const menu of menus) {
    for (const dish of menu.dishes) {
      if (!dishAllowed(user, dish).ok) continue;
      if (user.budget != null && dish.price > user.budget) continue;
      const slotHit = SLOT_WORDS[slot].test(dish.name) ? 12 : 0;
      ranked.push({
        dish_id: dish.id,
        name: dish.name,
        restaurant_id: menu.restaurant.id,
        restaurant_name: menu.restaurant.name,
        price: dish.price,
        veg_type: dish.veg_type,
        spice_level: dish.spice_level,
        score: slotHit + weatherBoost(dish, weather) + dish.rating,
      });
    }
  }
  ranked.sort((a, b) => b.score - a.score || a.price - b.price);
  const dishes: Suggestion[] = [];
  const seen = new Set<string>();
  for (const item of ranked) {
    if (seen.has(item.name.toLowerCase())) continue;
    seen.add(item.name.toLowerCase());
    dishes.push({
      dish_id: item.dish_id,
      name: item.name,
      restaurant_id: item.restaurant_id,
      restaurant_name: item.restaurant_name,
      price: item.price,
      veg_type: item.veg_type,
      spice_level: item.spice_level,
    });
    if (dishes.length === 3) break;
  }
  return { slot, hour_ist: hour, weather, dishes };
}

export function suggestionReply(set: SuggestionSet): string {
  if (set.dishes.length === 0) {
    return "I want to help. I could not find a safe dish for this hour. Which dish or cuisine should I look for?";
  }
  const weatherBit = set.weather
    ? ` ${set.weather.label}${set.weather.temperature_c != null ? `, ${Math.round(set.weather.temperature_c)}°C` : ""}.`
    : "";
  const list = set.dishes
    .map((dish) => `${dish.name} from ${dish.restaurant_name}, ₹${dish.price}`)
    .join("; ");
  return `${set.slot[0]?.toUpperCase()}${set.slot.slice(1)} ideas:${weatherBit} ${list}. Which one should I put on the table?`;
}
