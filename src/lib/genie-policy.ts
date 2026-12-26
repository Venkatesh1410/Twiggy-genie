import type { Diet, UserProfile } from "./types";

export const HIGH_VALUE_LIMIT = 2000;

export type ParsedRequest = {
  raw: string;
  normalized: string;
  dish: string | null;
  cuisine: string | null;
  restaurantQuery: string | null;
  quantity: number | null;
  maxPrice: number | null;
  statedPrice: boolean;
  maxEta: number | null;
  spiceMin: number | null;
  spiceMax: number | null;
  wantsLessSpicy: boolean;
  vagueNice: boolean;
  makeItTwo: boolean;
  swapPaneer: boolean;
  mentionsRecommend: boolean;
  wantsBetter: boolean;
  wantsSummary: boolean;
  wantsBest: boolean;
  wantsStatus: boolean;
};

export type SavedConstraints = {
  dish: string | null;
  cuisine: string | null;
  maxPrice: number | null;
  maxEta: number | null;
  spiceMin: number | null;
  spiceMax: number | null;
  vegetarian: boolean;
  noPeanuts: boolean;
};

const DISH_ALIASES: Array<{ dish: string; patterns: RegExp[] }> = [
  { dish: "paneer biryani", patterns: [/paneer biryanis?/i] },
  { dish: "chicken biryani", patterns: [/chicken biryanis?/i, /hyderabadi chicken biryani/i] },
  { dish: "veg dum biryani", patterns: [/veg(?:etable)? (?:dum )?biryanis?/i] },
  { dish: "egg fried rice", patterns: [/egg fried rice/i] },
  { dish: "prawn curry", patterns: [/prawn curry/i, /prawns?/i] },
  { dish: "paneer butter masala", patterns: [/paneer butter masala/i] },
  { dish: "chilli paneer", patterns: [/chilli paneer/i] },
  { dish: "kadai paneer", patterns: [/kadai paneer/i] },
  { dish: "masala dosa", patterns: [/masala dosa/i] },
  { dish: "mysore masala dosa", patterns: [/mysore masala dosa/i] },
  { dish: "idli sambar", patterns: [/idli/i] },
  { dish: "butter chicken", patterns: [/butter chicken/i] },
  { dish: "dal makhani", patterns: [/dal makhani/i] },
  { dish: "gulab jamun", patterns: [/gulab jamun/i] },
  { dish: "chocolate brownie", patterns: [/brownie/i] },
];

const CUISINE_ALIASES: Array<{ cuisine: string; patterns: RegExp[] }> = [
  { cuisine: "Chinese", patterns: [/\bchinese\b/i] },
  { cuisine: "South Indian", patterns: [/\bsouth indian\b/i] },
  { cuisine: "North Indian", patterns: [/\bnorth indian\b/i] },
  { cuisine: "Biryani", patterns: [/\bbiryani\b/i] },
  { cuisine: "Street Food", patterns: [/\bstreet food\b/i] },
  { cuisine: "Desserts", patterns: [/\bdesserts?\b/i, /\bsweet\b/i] },
  { cuisine: "Healthy", patterns: [/\bhealthy\b/i, /\blight\b/i] },
  { cuisine: "Seafood", patterns: [/\bseafood\b/i] },
];

export function normalizeMessage(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

export function isPlainYes(text: string): boolean {
  const value = normalizeMessage(text)
    .toLowerCase()
    .replace(/[.!]+$/g, "")
    .trim();
  return /^(yes|yes please|yes, place it|yes place it|confirm|haan|theek hai)$/.test(value);
}

export function isYesBut(text: string): boolean {
  const value = normalizeMessage(text).toLowerCase();
  return /^yes\b/.test(value) && /\bbut\b/.test(value);
}

export function isStatusQuestion(text: string): boolean {
  const normalized = normalizeMessage(text).toLowerCase();
  if (!normalized) return false;
  // A new order that also names a delivery window is not a status question.
  if (
    /\b(order|want|get me|find me|add)\b/.test(normalized) &&
    /\b(spicy|vegetarian|under|below|arrives? in|in \d+\s*(?:min|mins|minutes))\b/.test(normalized)
  ) {
    return false;
  }
  return (
    /\bhow long\b/.test(normalized) ||
    /\bhow soon\b/.test(normalized) ||
    /\bwhen will (it|this|that|the order|my order|the delivery|delivery|this delivery)\b/.test(normalized) ||
    /\bwhen (does|will) (it|this|the order|my order|the delivery) (arrive|come|get here|be here)\b/.test(
      normalized,
    ) ||
    /\b(what('?s| is) the )?(eta|delivery time)\b/.test(normalized) ||
    /\btrack(ing)?\b/.test(normalized) ||
    /\bwhere is my (order|food|delivery)\b/.test(normalized) ||
    /\border status\b/.test(normalized) ||
    /\b(what('?s| is) in (my |the )?cart|view (my |the )?cart|show (me )?(my |the )?cart|cart status)\b/.test(
      normalized,
    )
  );
}

export function parseRequest(text: string, user: UserProfile): ParsedRequest {
  const raw = text;
  const normalized = normalizeMessage(text);
  const lower = normalized.toLowerCase();

  let dish: string | null = null;
  for (const alias of DISH_ALIASES) {
    if (alias.patterns.some((pattern) => pattern.test(normalized))) {
      dish = alias.dish;
      break;
    }
  }
  if (!dish && /\bpaneer\b/i.test(normalized) && !/\bswap\b/i.test(normalized)) {
    dish = "paneer";
  }

  let cuisine: string | null = null;
  for (const alias of CUISINE_ALIASES) {
    if (alias.patterns.some((pattern) => pattern.test(normalized))) {
      cuisine = alias.cuisine;
      break;
    }
  }
  if (/\bdessert\b/i.test(normalized)) cuisine = "Desserts";
  if (/\bjain (food|lunch|dinner|meal)\b/i.test(normalized) && !cuisine) {
    cuisine = null;
  }

  const fromMatch = normalized.match(
    /\b(?:from|at)\s+([A-Za-z][A-Za-z0-9'&.\- ]{1,40}?)(?:,|$|\s+whatever|\s+please)/i,
  );
  const spiceHouse = normalized.match(/\bspice house\s+\d+\b/i);
  const restaurantQuery = spiceHouse?.[0] ?? fromMatch?.[1]?.trim() ?? null;

  let quantity: number | null = null;
  const qtyMatch = normalized.match(
    /\b(\d+)\s+(?:x\s+)?(?:paneer|chicken|egg|veg|mutton|prawn|dosa|biryani|thali|plates?|orders?)/i,
  );
  if (qtyMatch) quantity = Number(qtyMatch[1]);
  const orderQty = normalized.match(/\border\s+(\d+)\b/i);
  if (orderQty) quantity = Number(orderQty[1]);
  if (/\bfor two\b/i.test(normalized) || /\bmake it two\b/i.test(normalized)) quantity = 2;

  let maxPrice: number | null = null;
  const priceMatch = normalized.match(
    /(?:under|below|less than|upto|up to|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*(\d+)/i,
  );
  if (priceMatch) maxPrice = Number(priceMatch[1]);
  const rupeeMatch = normalized.match(/₹\s*(\d+)/);
  if (rupeeMatch && maxPrice == null) maxPrice = Number(rupeeMatch[1]);
  if (maxPrice == null && user.budget != null && (quantity == null || quantity === 1)) {
    maxPrice = user.budget;
  }

  let maxEta: number | null = null;
  const etaMatch = normalized.match(
    /(?:in|within|under|arrives? in)\s*(\d+)\s*(?:min|mins|minutes)/i,
  );
  if (etaMatch) maxEta = Number(etaMatch[1]);

  let spiceMin: number | null = null;
  let spiceMax: number | null = null;
  if (/\bspicy\b/i.test(normalized) || /\bhot\b/i.test(normalized)) spiceMin = 3;
  if (/\bless spicy\b/i.test(normalized) || /\bmild\b/i.test(normalized) || /\blight\b/i.test(normalized)) {
    spiceMax = 2;
  }

  return {
    raw,
    normalized,
    dish,
    cuisine,
    restaurantQuery,
    quantity,
    maxPrice: maxPrice != null && Number.isFinite(maxPrice) ? maxPrice : null,
    statedPrice: Boolean(priceMatch || rupeeMatch),
    maxEta,
    spiceMin,
    spiceMax,
    wantsLessSpicy: /\bless spicy\b/i.test(normalized),
    vagueNice: /^(something nice|something good|surprise me|you choose|whatever)\.?$/i.test(lower),
    makeItTwo: /\bmake it two\b/i.test(normalized),
    swapPaneer: /\bswap the paneer\b/i.test(normalized),
    mentionsRecommend: /\brecommend/i.test(normalized) || /\bwhatever they\b/i.test(normalized),
    wantsBetter: /\b(better option|another option|different option|something else)\b/i.test(normalized),
    wantsSummary: /\bsummar/i.test(normalized),
    wantsBest: /\bbest option\b/i.test(normalized) || /\bthe best\b/i.test(normalized),
    wantsStatus: isStatusQuestion(normalized),
  };
}

export function constraintsFrom(parsed: ParsedRequest, user: UserProfile): SavedConstraints {
  return {
    dish: parsed.dish,
    cuisine: parsed.cuisine,
    maxPrice: parsed.maxPrice,
    maxEta: parsed.maxEta,
    spiceMin: parsed.spiceMin,
    spiceMax: parsed.spiceMax,
    vegetarian: user.diet === "veg" || user.diet === "jain" || /\bvegetarian\b/i.test(parsed.normalized),
    noPeanuts: user.allergens.some((item) => item.toLowerCase() === "peanut") || /\bno peanuts?\b/i.test(parsed.normalized),
  };
}

export function mergeConstraints(parsed: ParsedRequest, saved: SavedConstraints | null): ParsedRequest {
  if (!saved) return parsed;
  if (!parsed.wantsBetter && !parsed.wantsSummary && !parsed.wantsBest) return parsed;
  const statedPrice = /(?:under|below|less than|upto|up to|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*\d+|₹\s*\d+/i.test(
    parsed.normalized,
  );
  return {
    ...parsed,
    dish: parsed.dish ?? saved.dish,
    cuisine: parsed.cuisine ?? saved.cuisine,
    maxPrice: statedPrice ? parsed.maxPrice : (saved.maxPrice ?? parsed.maxPrice),
    maxEta: parsed.maxEta ?? saved.maxEta,
    spiceMin: parsed.spiceMin ?? saved.spiceMin,
    spiceMax: parsed.spiceMax ?? saved.spiceMax,
  };
}

export function hasFreshConstraints(parsed: ParsedRequest): boolean {
  return Boolean(
    parsed.dish ||
      parsed.cuisine ||
      parsed.spiceMin != null ||
      parsed.maxEta != null ||
      /\bunder\b|\bbelow\b|₹/i.test(parsed.normalized),
  );
}

export function dietKnown(user: UserProfile): boolean {
  return Boolean(user.diet);
}

export function allergensKnown(user: UserProfile): boolean {
  return Array.isArray(user.allergens);
}

export function cityKnown(user: UserProfile): boolean {
  return Boolean(user.city);
}

export function hasActSignal(parsed: ParsedRequest): boolean {
  if (parsed.vagueNice) return false;
  if (parsed.makeItTwo) return false;
  if (parsed.wantsStatus) return false;
  if (parsed.restaurantQuery && parsed.mentionsRecommend && !parsed.dish && !parsed.cuisine) {
    return false;
  }
  if (parsed.restaurantQuery && !parsed.dish && !parsed.cuisine && parsed.maxPrice == null && parsed.spiceMin == null && parsed.maxEta == null) {
    return false;
  }
  return Boolean(
    parsed.cuisine ||
      parsed.dish ||
      parsed.statedPrice ||
      parsed.spiceMin != null ||
      parsed.spiceMax != null ||
      parsed.maxEta != null ||
      /\bjain (food|lunch|dinner|meal)\b/i.test(parsed.normalized) ||
      (/\bjain\b/i.test(parsed.normalized) && /\b(food|lunch|dinner|meal)\b/i.test(parsed.normalized)),
  );
}

export function shouldAskClarifyingQuestion(
  parsed: ParsedRequest,
  user: UserProfile,
  cartItemCount: number,
): { ask: true; question: string } | { ask: false } {
  if (parsed.makeItTwo && cartItemCount === 0) {
    return {
      ask: true,
      question: "Your cart is empty, so I cannot make anything two yet. Which dish should I add?",
    };
  }
  if (parsed.wantsStatus) {
    return { ask: false };
  }
  if (parsed.vagueNice || /^something nice\b/i.test(parsed.normalized) || /^(hi|hello|hey|namaste)\b/i.test(parsed.normalized)) {
    return {
      ask: true,
      question: "Happy to help. Which dish or cuisine should I look for, and do you have a budget?",
    };
  }
  if (!cityKnown(user) || !dietKnown(user) || !allergensKnown(user)) {
    return {
      ask: true,
      question: "I need your city, diet, and allergen list before I can search safely. Can you confirm those?",
    };
  }
  if (parsed.restaurantQuery && !hasActSignal(parsed)) {
    return {
      ask: true,
      question: `I will not guess a restaurant from "${parsed.restaurantQuery}". Which exact restaurant name should I search, or which dish do you want?`,
    };
  }
  if (!hasActSignal(parsed) && cartItemCount === 0) {
    return {
      ask: true,
      question: "Which dish, cuisine, budget, spice level, or delivery time should I use?",
    };
  }
  return { ask: false };
}

export function dishNameMatches(dishName: string, needle: string | null): boolean {
  if (!needle) return true;
  const haystack = dishName.toLowerCase();
  const query = needle.toLowerCase();
  if (query === "paneer") return haystack.includes("paneer");
  return haystack.includes(query);
}

export function cartFitsRequest(
  cart: {
    items: Array<{
      name: string;
      quantity: number;
      spice_level?: number;
      veg_type?: string;
      allergens?: string[];
    }>;
    total: number;
    eta_minutes: number | null;
  },
  parsed: ParsedRequest,
  user: UserProfile,
): boolean {
  if (!cart.items.length) return false;
  if (parsed.maxPrice != null && cart.total > parsed.maxPrice) return false;
  if (parsed.maxEta != null && (cart.eta_minutes == null || cart.eta_minutes > parsed.maxEta)) return false;
  if (parsed.quantity != null && cart.items.reduce((sum, item) => sum + item.quantity, 0) !== parsed.quantity) {
    return false;
  }
  for (const item of cart.items) {
    if (parsed.spiceMin != null && (item.spice_level ?? 0) < parsed.spiceMin) return false;
    if (parsed.spiceMax != null && (item.spice_level ?? 99) > parsed.spiceMax) return false;
    if (parsed.dish && !dishNameMatches(item.name, parsed.dish)) return false;
    if ((user.diet === "veg" || parsed.normalized.toLowerCase().includes("vegetarian")) && item.veg_type && item.veg_type !== "veg") {
      return false;
    }
    const allergens = (item.allergens ?? []).map((value) => value.toLowerCase());
    if (user.allergens.some((allergen) => allergens.includes(allergen.toLowerCase()))) return false;
  }
  return true;
}

export function dietAllows(
  diet: Diet,
  dish: { veg_type: string; jain_friendly: boolean },
): boolean {
  if (diet === "veg") return dish.veg_type === "veg";
  if (diet === "jain") return dish.jain_friendly;
  if (diet === "eggetarian") return dish.veg_type !== "nonveg";
  return true;
}
