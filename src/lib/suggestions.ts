import { getMenu, searchRestaurants } from "./commerce";
import { dishAllowed } from "./guardrails";
import type { UserProfile } from "./types";

export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner" | "late night";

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

const CITY_PINS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
  Pune: { lat: 18.51159, lng: 73.87447 },
};

const SLOT_WORDS: Record<MealSlot, RegExp> = {
  breakfast: /\b(idli|dosa|poha|upma|uttapam|pongal|paratha)\b/i,
  lunch: /\b(thali|biryani|rice|meal|curry|roti)\b/i,
  snack: /\b(chaat|pani puri|sandwich|pakora|samosa|bhel)\b/i,
  dinner: /\b(curry|biryani|roti|naan|thali|paneer|dal)\b/i,
  "late night": /\b(dosa|maggi|roll|fried rice|noodle)\b/i,
};

export function istHour(now = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).format(now);
  return Number(hour);
}

export function mealSlot(hour: number): MealSlot {
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late night";
}

export function isSuggestionRequest(text: string): boolean {
  return /^(i'?m hungry|i am hungry|what do you recommend|suggest something|hungry)\??$/i.test(text.trim());
}

async function readWeather(city: string | null): Promise<SuggestionSet["weather"]> {
  const pin = city ? CITY_PINS[city] : null;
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
  const hour = istHour(now);
  const slot = mealSlot(hour);
  const weather = await readWeather(user.city);
  const restaurants = await searchRestaurants(
    { city: user.city, orderable: true, veg: user.diet === "veg" || user.diet === "jain" },
    user,
  );
  const ranked: Array<Suggestion & { score: number }> = [];
  for (const restaurant of restaurants.slice(0, 12)) {
    const menu = await getMenu(restaurant.id, user);
    for (const dish of menu.dishes) {
      if (!dishAllowed(user, dish).ok) continue;
      if (user.budget != null && dish.price > user.budget) continue;
      const slotHit = SLOT_WORDS[slot].test(dish.name) ? 12 : 0;
      ranked.push({
        dish_id: dish.id,
        name: dish.name,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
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
