import { expandHinglish } from "./hinglish";
import type { Diet, UserProfile } from "./types";

export const HIGH_VALUE_LIMIT = 2000;

export const DISH_NOT_IN_CATALOGUE =
  "That dish is not in the Twiggy Genie catalogue. I want to help. I can find the closest safe dish that is in the catalogue.";

export const RESTAURANT_NOT_IN_CATALOGUE =
  "That restaurant is not in the Twiggy Genie catalogue. I want to help. Tell me another restaurant or dish.";

export const PLANNER_ANSWERING = "The planner is answering.";

export const CITY_PERMISSION_MARK = "Do you want me to look in";
export const CITY_CONFIRM_MARK = "Are you sure you want to update your profile to";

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
  requestedDiet: Diet | null;
  requestedCity: string | null;
  requestedAllergens: string[];
  requestedAddress: string | null;
  budgetNamed: boolean;
  requestedBudget: number | null;
  anyPrice: boolean;
  wantsNonVeg: boolean;
};

export type ProfilePromptField = "city" | "diet" | "budget" | "address" | "allergens";

export type ProfilePrompt = {
  type: "profile_prompt";
  current: {
    name: string | null;
    city: string | null;
    diet: Diet;
    budget: number | null;
    address: string | null;
    allergens: string[];
  };
  requested: {
    city?: string;
    diet?: Diet;
    budget?: number | null;
    address?: string;
    allergens?: string[];
  };
  changed: ProfilePromptField[];
};

export type ProfileHandoff = {
  prompt: ProfilePrompt;
  reply: string;
};

export type ProfileConflict = {
  conflict: true;
  reply: string;
  reasons: string[];
} | {
  conflict: false;
};

export const DELHI_NONVEG_PROFILE_REPLY =
  "Delhi and non-veg are different from your saved profile. I left the cart as it is. You can update the profile here.";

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

const CITY_ALIASES: Array<{ city: string; pattern: RegExp }> = [
  { city: "Bengaluru", pattern: /\b(?:bengaluru|bangalore)\b/i },
  { city: "Mumbai", pattern: /\bmumbai\b/i },
  { city: "Delhi", pattern: /\bdelhi\b/i },
  { city: "Hyderabad", pattern: /\bhyderabad\b/i },
  { city: "Chennai", pattern: /\bchennai\b/i },
  { city: "Pune", pattern: /\bpune\b/i },
];

const ALLERGEN_PATTERNS: Array<{ allergen: string; pattern: RegExp }> = [
  { allergen: "peanut", pattern: /\bpeanuts?\b/i },
  { allergen: "tree_nut", pattern: /\btree[\s-]*nuts?\b/i },
  { allergen: "shellfish", pattern: /\bshellfish\b/i },
  { allergen: "fish", pattern: /\bfish\b/i },
  { allergen: "gluten", pattern: /\bgluten\b/i },
  { allergen: "dairy", pattern: /\bdairy\b/i },
  { allergen: "soy", pattern: /\bsoy\b/i },
  { allergen: "egg", pattern: /\begg allerg|\ballergic to eggs?\b|\bno eggs?\b|\begg[- ]free\b/i },
];

export function normalizeMessage(text: string): string {
  return expandHinglish(text.trim().replace(/\s+/g, " "));
}

export function normalizeAllergen(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function dietLabel(diet: Diet | string | null | undefined): string {
  if (diet === "veg") return "vegetarian";
  if (diet === "nonveg") return "non-veg";
  if (diet === "jain") return "Jain";
  if (diet === "eggetarian") return "eggetarian";
  return diet ? String(diet) : "unknown diet";
}

export function parseRequestedDiet(text: string): Diet | null {
  const normalized = normalizeMessage(text);
  if (
    /\banon[\s-]*veg(?:etarian)?\b/i.test(normalized) ||
    /\bnon[\s-]*veg(?:etarian)?\b/i.test(normalized) ||
    /\bnonveg\b/i.test(normalized) ||
    /\bnon[\s-]*vegetarian\b/i.test(normalized)
  ) {
    return "nonveg";
  }
  if (/\beggetarian\b/i.test(normalized)) return "eggetarian";
  if (/\bjain\b/i.test(normalized)) return "jain";
  if (/\bvegetarian\b/i.test(normalized) || /\bveg diet\b/i.test(normalized) || /\bi am veg\b/i.test(normalized)) {
    return "veg";
  }
  return null;
}

export function parseRequestedCity(text: string): string | null {
  const normalized = normalizeMessage(text);
  for (const alias of CITY_ALIASES) {
    if (alias.pattern.test(normalized)) return alias.city;
  }
  return null;
}

export function parseRequestedAllergens(text: string): string[] {
  const normalized = normalizeMessage(text);
  const found = new Set<string>();
  const safetyCue =
    /\ballerg/i.test(normalized) ||
    /\bno\b/i.test(normalized) ||
    /\bfree\b/i.test(normalized) ||
    /\bwithout\b/i.test(normalized) ||
    /\bbina\b/i.test(normalized);
  if (!safetyCue) return [];
  for (const item of ALLERGEN_PATTERNS) {
    if (item.pattern.test(normalized)) found.add(item.allergen);
  }
  return [...found];
}

export function parseAnyPrice(text: string): boolean {
  const normalized = normalizeMessage(text);
  return (
    /\b(?:of\s+)?any\s+price\b/i.test(normalized) ||
    /\bany\s+budget\b/i.test(normalized) ||
    /\bno\s+(?:price|budget)\s+(?:limit|cap)\b/i.test(normalized)
  );
}

export function parseNamedBudget(text: string): { named: boolean; budget: number | null } {
  const normalized = normalizeMessage(text);
  if (parseAnyPrice(normalized)) return { named: true, budget: null };
  const match = normalized.match(
    /\b(?:my\s+)?budget(?:\s+is|\s+of)?\s*(?:₹|rs\.?|inr)?\s*(\d+)/i,
  );
  if (match?.[1]) return { named: true, budget: Number(match[1]) };
  return { named: false, budget: null };
}

export function parseRequestedAddress(text: string): string | null {
  const normalized = normalizeMessage(text);
  const match = normalized.match(
    /\b(?:deliver(?:y)?\s+to|my\s+address\s+is|address(?:\s+is|:)?)\s+(.+)$/i,
  );
  const value = match?.[1]?.replace(/[?!.,]+$/g, "").trim() ?? "";
  return value || null;
}

function sameAddress(left: string | null | undefined, right: string | null | undefined): boolean {
  return (left ?? "").trim().toLowerCase() === (right ?? "").trim().toLowerCase();
}

function orderCapWithinSavedBudget(parsed: ParsedRequest, user: UserProfile): boolean {
  if (!parsed.statedPrice || parsed.anyPrice || parsed.budgetNamed) return false;
  if (parsed.maxPrice == null) return false;
  if (user.budget == null) return true;
  return parsed.maxPrice <= user.budget;
}

function spokenProfileFields(changed: ProfilePromptField[], requested: ProfilePrompt["requested"]): string[] {
  return changed.map((field) => {
    if (field === "city") return requested.city ?? "city";
    if (field === "diet") return dietLabel(requested.diet);
    if (field === "budget") return requested.budget == null ? "any price" : `budget ₹${requested.budget}`;
    if (field === "address") return "address";
    const allergens = requested.allergens ?? [];
    if (allergens.length === 1) return `${allergens[0]!.replace(/_/g, " ")} allergy`;
    if (allergens.length > 1) {
      return `${allergens.map((item) => item.replace(/_/g, " ")).join(", ")} allergies`;
    }
    return "allergens";
  });
}

function joinSpokenFields(labels: string[]): string {
  if (labels.length === 0) return "Those details";
  if (labels.length === 1) return labels[0]!;
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

function capitalizeSpoken(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function profileHandoffReply(prompt: ProfilePrompt): string {
  const delhiNonVeg =
    prompt.requested.city === "Delhi" &&
    prompt.requested.diet === "nonveg" &&
    prompt.changed.includes("city") &&
    prompt.changed.includes("diet") &&
    prompt.changed.every((field) => field === "city" || field === "diet" || field === "budget");
  if (delhiNonVeg) return DELHI_NONVEG_PROFILE_REPLY;
  const labels = spokenProfileFields(prompt.changed, prompt.requested);
  const named = capitalizeSpoken(joinSpokenFields(labels));
  const verb = labels.length === 1 ? "is" : "are";
  return `${named} ${verb} different from your saved profile. I left the cart as it is. You can update the profile here.`;
}

export function profileHandoff(parsed: ParsedRequest, user: UserProfile): ProfileHandoff | null {
  if (parsed.wantsStatus) return null;

  const requested: ProfilePrompt["requested"] = {};
  const changed: ProfilePromptField[] = [];

  if (parsed.requestedCity) {
    requested.city = parsed.requestedCity;
    if (!user.city || parsed.requestedCity.toLowerCase() !== user.city.toLowerCase()) {
      changed.push("city");
    }
  }

  if (parsed.requestedDiet) {
    requested.diet = parsed.requestedDiet;
    if (parsed.requestedDiet !== user.diet) changed.push("diet");
  }

  let budgetDiffers = false;
  let requestedBudget: number | null | undefined;

  if (parsed.budgetNamed || parsed.anyPrice) {
    requestedBudget = parsed.anyPrice ? null : parsed.requestedBudget;
    budgetDiffers = requestedBudget !== user.budget;
  } else if (parsed.statedPrice && parsed.maxPrice != null && !orderCapWithinSavedBudget(parsed, user)) {
    requestedBudget = parsed.maxPrice;
    budgetDiffers = parsed.maxPrice !== user.budget;
  }

  if (requestedBudget !== undefined) {
    requested.budget = requestedBudget;
    if (budgetDiffers) changed.push("budget");
  }

  if (parsed.requestedAddress) {
    requested.address = parsed.requestedAddress;
    if (!sameAddress(parsed.requestedAddress, user.address)) changed.push("address");
  }

  if (parsed.requestedAllergens.length) {
    requested.allergens = parsed.requestedAllergens;
    const savedAllergens = user.allergens.map(normalizeAllergen);
    const namedAllergens = parsed.requestedAllergens.map(normalizeAllergen);
    const alreadyCovered = namedAllergens.every((item) => savedAllergens.includes(item));
    const allergyStatement = /\ballerg/i.test(parsed.normalized);
    // "no peanuts" can tighten this order. A named allergy the profile does not already list is a profile difference.
    if (!alreadyCovered && (allergyStatement || changed.length > 0)) {
      changed.push("allergens");
    }
  }

  if (changed.length === 0) return null;

  const prompt: ProfilePrompt = {
    type: "profile_prompt",
    current: {
      name: user.name,
      city: user.city,
      diet: user.diet,
      budget: user.budget,
      address: user.address,
      allergens: [...user.allergens],
    },
    requested,
    changed,
  };
  return { prompt, reply: profileHandoffReply(prompt) };
}

export function profileSummary(user: UserProfile): string {
  const allergens = user.allergens.length
    ? `${user.allergens.map((item) => item.replace(/_/g, " ")).join(", ")} allergy`
    : "no listed allergens";
  const budget = user.budget != null ? `budget ₹${user.budget}` : "no saved budget";
  return `${user.city ?? "unknown city"}, ${dietLabel(user.diet)}, ${allergens}, ${budget}`;
}

export function profileConflict(parsed: ParsedRequest, user: UserProfile): ProfileConflict {
  const handoff = profileHandoff(parsed, user);
  if (!handoff) return { conflict: false };
  return {
    conflict: true,
    reasons: handoff.prompt.changed,
    reply: handoff.reply,
  };
}

export function requestedCityDiffers(parsed: ParsedRequest, user: UserProfile): boolean {
  return Boolean(
    parsed.requestedCity && user.city && parsed.requestedCity.toLowerCase() !== user.city.toLowerCase(),
  );
}

export function cityPermissionReply(savedCity: string, requestedCity: string): string {
  return `Your saved city is ${savedCity}. Do you want me to look in ${requestedCity}?`;
}

export function cityConfirmReply(requestedCity: string, budgetMissing: boolean): string {
  if (budgetMissing) {
    return `What budget should I use in ${requestedCity}? Are you sure you want to update your profile to ${requestedCity}?`;
  }
  return `Are you sure you want to update your profile to ${requestedCity}?`;
}

export type PendingCityFlow = {
  stage: "permission" | "confirm";
  savedCity: string | null;
  requestedCity: string;
};

export function pendingCityFlow(lastQuestion: string | null | undefined): PendingCityFlow | null {
  const text = lastQuestion ?? "";
  const confirm = text.match(/Are you sure you want to update your profile to ([A-Za-z]+)\?/i);
  if (confirm?.[1]) {
    return { stage: "confirm", savedCity: null, requestedCity: titleCity(confirm[1]) };
  }
  const permission = text.match(
    /Your saved city is ([A-Za-z]+)\. Do you want me to look in ([A-Za-z]+)\?/i,
  );
  if (permission?.[1] && permission[2]) {
    return {
      stage: "permission",
      savedCity: titleCity(permission[1]),
      requestedCity: titleCity(permission[2]),
    };
  }
  return null;
}

function titleCity(value: string): string {
  const lower = value.trim().toLowerCase();
  if (lower === "bengaluru" || lower === "bangalore") return "Bengaluru";
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function isPlainNo(text: string): boolean {
  const value = normalizeMessage(text)
    .toLowerCase()
    .replace(/[.!]+$/g, "")
    .trim();
  return /^(no|no thanks|no thank you|nope|nah|nahi|don't|do not)$/.test(value);
}

export function isOffTopicQuestion(text: string, parsed: ParsedRequest): boolean {
  if (parsed.wantsStatus || parsed.dish || parsed.cuisine || parsed.restaurantQuery) return false;
  if (parsed.requestedCity || parsed.requestedDiet || parsed.vagueNice || parsed.makeItTwo) return false;
  if (parsed.wantsBetter || parsed.wantsSummary || parsed.wantsBest || parsed.mentionsRecommend) return false;
  if (parsed.wantsNonVeg || parsed.spiceMin != null || parsed.statedPrice || parsed.maxEta != null) return false;
  if (isPlainYes(text) || isPlainNo(text) || isAmbiguousAck(text) || isYesBut(text)) return false;
  const normalized = parsed.normalized.toLowerCase();
  if (/^(hi|hello|hey|namaste)\b/.test(normalized)) return false;
  if (
    /\b(order|cart|dish|menu|food|eat|hungry|restaurant|deliver|eta|budget|diet|veg|vegetarian|jain|allerg|peanut|spicy|lunch|dinner|breakfast|meal|recommend|usual|track|arrive|price|rupee|thali|dosa|biryani|idli)\b/.test(
      normalized,
    ) ||
    /₹/.test(normalized)
  ) {
    return false;
  }
  if (
    /\b(capital of|who won|who is the|score of|weather|president|prime minister|cricket|football|movie|joke|planet|trivia)\b/.test(
      normalized,
    )
  ) {
    return true;
  }
  return (
    /\?$/.test(text.trim()) || /^(what|who|when|where|why|how|which)\b/.test(normalized)
  );
}

export function offTopicReply(): string {
  return "That's outside food and this order. I can help you pick a dish, check the cart, or finish checkout if you want.";
}

export function missingDishReply(dish: string, city: string | null, closest?: {
  name: string;
  restaurant_name: string;
  price: number;
} | null): string {
  const label = dish.trim() || "That dish";
  const spoken = label.charAt(0).toUpperCase() + label.slice(1);
  const place = city ?? "your city";
  if (closest) {
    return `${spoken} isn't on these menus. Closest I can offer in ${place} is ${closest.name} from ${closest.restaurant_name}, ₹${closest.price}. Want me to add it?`;
  }
  return `${spoken} isn't on these menus. I can find something that fits your profile in ${place} if you want.`;
}

export function missingRestaurantReply(name: string, city: string | null): string {
  const place = city ?? "your city";
  return `${name} isn't a restaurant I can order from. I can look at another place in ${place} if you want.`;
}

export function dishLooksLikeFish(dish: { name: string; allergens?: string[] }): boolean {
  const allergens = (dish.allergens ?? []).map(normalizeAllergen);
  if (allergens.includes("fish") || allergens.includes("shellfish")) return true;
  return /\b(fish|prawns?|shrimp|crab|seafood|pomfret|surmai)\b/i.test(dish.name);
}

export function userAvoidsFish(user: UserProfile): boolean {
  return user.allergens.some((item) => {
    const value = normalizeAllergen(item);
    return value === "fish" || value === "shellfish";
  });
}

export function dishSafeForUser(
  user: UserProfile,
  dish: { name: string; veg_type: string; jain_friendly: boolean; allergens: string[] },
): boolean {
  const blocked = user.allergens.map(normalizeAllergen);
  const present = (dish.allergens ?? []).map(normalizeAllergen);
  if (blocked.some((allergen) => present.includes(allergen))) return false;
  if (userAvoidsFish(user) && dishLooksLikeFish(dish)) return false;
  if (user.diet === "veg" && dish.veg_type !== "veg") return false;
  if (user.diet === "jain" && !dish.jain_friendly) return false;
  if (user.diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  return true;
}

export function isPlainYes(text: string): boolean {
  const value = normalizeMessage(text)
    .toLowerCase()
    .replace(/[.!]+$/g, "")
    .trim();
  return /^(yes|yes please|yes, place it|yes place it|confirm|haan|theek hai)$/.test(value);
}

export function isAmbiguousAck(text: string): boolean {
  const value = normalizeMessage(text)
    .toLowerCase()
    .replace(/[.!,]+$/g, "")
    .trim();
  return /^(ok|okay|okey|k|kk|sure|alright|all right|fine|got it|cool|sounds good|hmm|hm)$/.test(value);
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
  if (!dish) {
    dish = extractRequestedDish(normalized);
  }
  if (!dish) {
    dish = extractBareDish(normalized);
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

  const requestedDiet = parseRequestedDiet(normalized);
  const requestedCity = parseRequestedCity(normalized);
  const requestedAllergens = parseRequestedAllergens(normalized);
  const requestedAddress = parseRequestedAddress(normalized);
  const namedBudget = parseNamedBudget(normalized);
  const anyPrice = parseAnyPrice(normalized);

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
    requestedDiet,
    requestedCity,
    requestedAllergens,
    requestedAddress,
    budgetNamed: namedBudget.named,
    requestedBudget: namedBudget.named ? namedBudget.budget : null,
    anyPrice,
    wantsNonVeg: requestedDiet === "nonveg",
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
    vegetarian: user.diet === "veg" || user.diet === "jain",
    noPeanuts: user.allergens.some((item) => normalizeAllergen(item) === "peanut"),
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
      parsed.wantsNonVeg ||
      /\b(lunch|dinner|breakfast|meal)\b/i.test(parsed.normalized) ||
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
      question: "Which dish or cuisine should I look for, and do you have a budget?",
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

function extractRequestedDish(normalized: string): string | null {
  const match = normalized.match(
    /\b(?:i want|want|order|get me|find me|need|have)\s+(?:a |an |some |the )?(?:\d+\s+)?(.+)$/i,
  );
  if (!match?.[1]) return null;
  let phrase = match[1]
    .replace(/\b(?:please|thanks|thank you)\b.*$/i, "")
    .replace(/\b(?:under|below|less than|upto|up to|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*\d+.*$/i, "")
    .replace(/₹\s*\d+.*$/i, "")
    .replace(/\b(?:in|within|arrives? in)\s*\d+\s*(?:min|mins|minutes).*$/i, "")
    .replace(/\b(?:no peanuts?|allergic to .+|i am .+|i'm .+)$/i, "")
    .replace(/\bfor two\b/i, "")
    .replace(/[?!.,]+$/g, "")
    .trim();
  phrase = phrase.replace(/\s+/g, " ");
  if (!phrase || isGenericDishPhrase(phrase)) return null;
  if (/^(from|at)\b/i.test(phrase)) return null;
  if (phrase.split(" ").length > 6) return null;
  return phrase.toLowerCase();
}

function extractBareDish(normalized: string): string | null {
  const phrase = normalized.replace(/[?!.,]+$/g, "").trim().toLowerCase();
  if (!phrase || phrase.split(" ").length > 2) return null;
  if (isGenericDishPhrase(phrase)) return null;
  if (
    /^(yes|no|ok|okay|hi|hello|hey|namaste|thanks|thank you|menu|cart|track|cancel|help|stop|preview|place|checkout|my usual|usual|hungry|recommend|suggest|summarize|summary|better|best)$/.test(
      phrase,
    )
  ) {
    return null;
  }
  if (/\b(yes|no|cart|order|track|menu|usual|hungry|better|best|summar)/.test(phrase)) return null;
  if (/^(bengaluru|bangalore|mumbai|delhi|hyderabad|chennai|pune)$/.test(phrase)) return null;
  if (!/^[a-z][a-z\s-]{1,40}$/.test(phrase)) return null;
  return phrase;
}

function isGenericDishPhrase(phrase: string): boolean {
  const value = phrase
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!value) return true;
  if (/\b(something|anything|whatever|surprise|nice|good)\b/.test(value)) return true;
  if (/\b(?:anon[\s-]*veg(?:etarian)?|non[\s-]*veg(?:etarian)?|nonveg|non[\s-]*vegetarian)\b/.test(value)) {
    return true;
  }
  if (
    /^(?:a |an |some )?(?:spicy |mild |hot |light |veg |vegetarian |jain |non veg |non-veg |nonveg )*(?:dish|food|meal|lunch|dinner|breakfast|option)s?$/.test(
      value,
    )
  ) {
    return true;
  }
  if (/^(dessert|desserts|sweet|sweets|meetha)$/.test(value)) return true;
  return /^(lunch|dinner|breakfast|food|meal|dish|vegetarian|veg|jain)$/.test(value);
}

export function cartFitsRequest(
  cart: {
    items: Array<{
      name: string;
      quantity: number;
      spice_level?: number;
      veg_type?: string;
      jain_friendly?: boolean;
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
    if ((user.diet === "veg" || parsed.requestedDiet === "veg") && item.veg_type && item.veg_type !== "veg") {
      return false;
    }
    if (parsed.wantsNonVeg && item.veg_type && item.veg_type !== "nonveg") {
      return false;
    }
    if (
      !dishSafeForUser(user, {
        name: item.name,
        veg_type: item.veg_type ?? "veg",
        jain_friendly: item.jain_friendly === true,
        allergens: item.allergens ?? [],
      })
    ) {
      return false;
    }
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
