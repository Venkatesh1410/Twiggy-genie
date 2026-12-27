import {
  dishNameMatches,
  dishSafeForUser,
  hasActSignal,
  HIGH_VALUE_LIMIT,
  isStatusQuestion,
  missingDishReply,
  missingRestaurantReply,
  parseRequest,
  profileConflict,
  shouldAskClarifyingQuestion,
  userAvoidsFish,
  type ParsedRequest,
} from "./genie-policy";
import type { GenieMcpSession, ToolInvokeResult } from "./genie-tools";
import { latestOrder as loadLatestOrder } from "./commerce";
import { query } from "./db";
import type { CartView, OrderView, UserProfile } from "./types";

export type PlannerEmit = (event: Record<string, unknown>) => void;

export type CandidateDish = {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  price: number;
  spice_level: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  prep_minutes: number;
  rating: number;
  eta_minutes: number | null;
};

type RestaurantHit = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  is_open: boolean;
  rating?: number;
  eta_minutes?: number | null;
  lat?: number;
  lng?: number;
};

function asRestaurants(data: Record<string, unknown>): RestaurantHit[] {
  return Array.isArray(data.restaurants) ? (data.restaurants as RestaurantHit[]) : [];
}

function asDishes(data: Record<string, unknown>): Array<Record<string, unknown>> {
  return Array.isArray(data.dishes) ? (data.dishes as Array<Record<string, unknown>>) : [];
}

function cartFrom(result: ToolInvokeResult): CartView | null {
  if (result.cart) return result.cart;
  const cart = result.data.cart;
  if (cart && typeof cart === "object") return cart as CartView;
  return null;
}

async function emitTool(
  mcp: GenieMcpSession,
  emit: PlannerEmit,
  name: string,
  args: Record<string, unknown>,
  options?: { allowPlaceOrder?: boolean; allowHighValueConfirm?: boolean },
): Promise<ToolInvokeResult> {
  const id = `${name}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  emit({ type: "tool_call", id, name, args, status: "running" });
  const result = await mcp.call(name, args, options);
  emit({
    type: "tool_result",
    id,
    name,
    args,
    result: result.summary,
    status: result.isError ? "error" : "done",
    error: result.isError ? result.text : undefined,
  });
  if (result.cart && (name === "add_to_cart" || name === "view_cart" || name === "update_cart" || name === "remove_from_cart" || name === "place_order")) {
    emit({ type: "cart", cart: result.cart });
  }
  return result;
}

function scoreCandidate(candidate: CandidateDish, parsed: ParsedRequest): number {
  let score = candidate.rating * 10;
  if (parsed.dish && dishNameMatches(candidate.name, parsed.dish)) score += 50;
  const tokens = (parsed.dish ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 2);
  for (const token of tokens) {
    if (candidate.name.toLowerCase().includes(token)) score += 35;
  }
  if (parsed.cuisine && candidate.name.toLowerCase().includes(parsed.cuisine.toLowerCase())) {
    score += 10;
  }
  if (parsed.spiceMin != null && candidate.spice_level >= parsed.spiceMin) score += 8;
  if (parsed.spiceMax != null && candidate.spice_level <= parsed.spiceMax) score += 8;
  score -= candidate.price / 100;
  if (candidate.eta_minutes != null) score -= candidate.eta_minutes / 20;
  return score;
}

function dishEta(restaurantEta: number | null | undefined, prep: number): number | null {
  if (restaurantEta == null) return prep + 8;
  const travel = Math.max(8, restaurantEta - 15);
  return prep + travel;
}

function rankRestaurants(restaurants: RestaurantHit[], parsed: ParsedRequest): RestaurantHit[] {
  const wantsDessert = parsed.cuisine === "Desserts";
  return [...restaurants].sort((a, b) => {
    if (!wantsDessert) {
      const dessertA = a.cuisine === "Desserts" ? 1 : 0;
      const dessertB = b.cuisine === "Desserts" ? 1 : 0;
      if (dessertA !== dessertB) return dessertA - dessertB;
    }
    if (parsed.maxEta != null) {
      const eta = (a.eta_minutes ?? 99) - (b.eta_minutes ?? 99);
      if (eta !== 0) return eta;
    }
    const rating = (b.rating ?? 0) - (a.rating ?? 0);
    if (rating !== 0) return rating;
    return (a.eta_minutes ?? 99) - (b.eta_minutes ?? 99);
  });
}

function dishesFromMenus(
  menus: Array<{ restaurant: RestaurantHit; dishes: Array<Record<string, unknown>> }>,
  user: UserProfile,
  parsed: ParsedRequest,
  options: { relaxDish?: boolean; excludeDishIds?: string[] },
): CandidateDish[] {
  const candidates: CandidateDish[] = [];
  for (const { restaurant, dishes } of menus) {
    for (const dish of dishes) {
      const dishId = String(dish.dish_id ?? dish.id ?? "");
      const name = String(dish.name ?? "");
      const allergens = Array.isArray(dish.allergens) ? dish.allergens.map(String) : [];
      const veg_type = String(dish.veg_type ?? "");
      const jain_friendly = dish.jain_friendly === true;
      const price = Number(dish.price ?? 0);
      const spice_level = Number(dish.spice_level ?? 0);
      const prep_minutes = Number(dish.prep_minutes ?? 15);
      const rating = Number(dish.rating ?? 0);
      if (
        !dishSafeForUser(user, {
          name,
          veg_type,
          jain_friendly,
          allergens,
        })
      ) {
        continue;
      }
      if (options.excludeDishIds?.includes(dishId)) continue;
      if (parsed.spiceMin != null && parsed.spiceMin >= 3 && /rasmalai|gulab|jamun|brownie|ice cream|kheer|halwa|jalebi|laddu|dessert/i.test(name)) {
        continue;
      }
      if (!options.relaxDish && parsed.dish && !dishNameMatches(name, parsed.dish)) continue;
      if (parsed.spiceMin != null && spice_level < parsed.spiceMin) continue;
      if (parsed.spiceMax != null && spice_level > parsed.spiceMax) continue;
      const quantity = parsed.quantity ?? 1;
      if (parsed.maxPrice != null && price * quantity > parsed.maxPrice) continue;
      const eta = dishEta(restaurant.eta_minutes ?? null, prep_minutes);
      if (parsed.maxEta != null && eta != null && eta > parsed.maxEta) continue;
      candidates.push({
        dish_id: dishId,
        name,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        price,
        spice_level,
        veg_type,
        jain_friendly,
        allergens,
        prep_minutes,
        rating,
        eta_minutes: eta,
      });
    }
  }
  const preferNonVeg = parsed.wantsNonVeg || (user.diet === "nonveg" && !parsed.dish);
  const ranked = preferNonVeg && candidates.some((dish) => dish.veg_type === "nonveg")
    ? candidates.filter((dish) => dish.veg_type === "nonveg")
    : candidates;
  ranked.sort((a, b) => scoreCandidate(b, parsed) - scoreCandidate(a, parsed));
  return ranked;
}

export async function collectCandidates(
  mcp: GenieMcpSession,
  emit: PlannerEmit,
  user: UserProfile,
  parsed: ParsedRequest,
  options: { relaxDish?: boolean; relaxCuisine?: boolean; excludeDishIds?: string[] } = {},
): Promise<{
  candidates: CandidateDish[];
  restaurantMiss: boolean;
  dishMiss: boolean;
  searchedName: string | null;
  cuisineMiss: boolean;
  relaxedDish: boolean;
}> {
  const searchArgs: Record<string, unknown> = {
    city: user.city ?? undefined,
    orderable: true,
    veg: user.diet === "veg" || user.diet === "jain" ? true : undefined,
  };
  if (parsed.restaurantQuery) searchArgs.query = parsed.restaurantQuery;

  const search = await emitTool(mcp, emit, "search_restaurants", searchArgs);
  let restaurants = asRestaurants(search.data).filter((row) => row.is_open !== false);

  if (parsed.restaurantQuery) {
    const needle = parsed.restaurantQuery.trim().toLowerCase();
    const inCity = restaurants.filter((row) => row.name.trim().toLowerCase().includes(needle));
    if (inCity.length === 0) {
      const catalogueHit = await restaurantInCatalogue(mcp, emit, parsed.restaurantQuery);
      return {
        candidates: [],
        restaurantMiss: !catalogueHit,
        dishMiss: false,
        searchedName: parsed.restaurantQuery,
        cuisineMiss: false,
        relaxedDish: false,
      };
    }
    restaurants = inCity;
  }

  let cuisineMiss = false;
  if (!options.relaxCuisine && parsed.cuisine) {
    const cuisine = parsed.cuisine.trim().toLowerCase();
    const matched = restaurants.filter((row) => row.cuisine.trim().toLowerCase() === cuisine);
    if (matched.length > 0) restaurants = matched;
    else cuisineMiss = true;
  }

  const menus: Array<{ restaurant: RestaurantHit; dishes: Array<Record<string, unknown>> }> = [];
  let ranked = rankRestaurants(restaurants, parsed);
  if (parsed.dish) {
    const serving = await restaurantIdsServingDish(parsed.dish);
    const preferred = ranked.filter((restaurant) => serving.has(restaurant.id));
    if (preferred.length > 0) ranked = preferred;
  }
  let namedDishSeen = false;
  for (const restaurant of ranked.slice(0, 3)) {
    const menu = await emitTool(mcp, emit, "get_menu", { restaurant_id: restaurant.id });
    if (menu.isError) continue;
    const dishes = asDishes(menu.data);
    menus.push({ restaurant, dishes });
    if (parsed.dish && dishes.some((dish) => dishNameMatches(String(dish.name ?? ""), parsed.dish))) {
      namedDishSeen = true;
    }
    if (parsed.dish && namedDishSeen) {
      const named = dishesFromMenus(menus, user, parsed, options);
      if (named.length > 0) break;
    }
  }

  let candidates = dishesFromMenus(menus, user, parsed, options);
  let relaxedDish = false;
  let dishMiss = false;
  if (parsed.dish && !namedDishSeen && !options.relaxDish) {
    const exists = await dishInCatalogue(parsed.dish);
    if (!exists) {
      dishMiss = true;
    } else if (candidates.length === 0 && parsed.spiceMin == null) {
      candidates = dishesFromMenus(menus, user, parsed, { ...options, relaxDish: true });
      relaxedDish = candidates.length > 0;
    }
  } else if (candidates.length === 0 && parsed.dish && !options.relaxDish && parsed.spiceMin == null) {
    candidates = dishesFromMenus(menus, user, parsed, { ...options, relaxDish: true });
    relaxedDish = candidates.length > 0;
  }

  return {
    candidates,
    restaurantMiss: false,
    dishMiss,
    searchedName: parsed.restaurantQuery,
    cuisineMiss,
    relaxedDish,
  };
}

async function restaurantInCatalogue(
  mcp: GenieMcpSession,
  emit: PlannerEmit,
  name: string,
): Promise<boolean> {
  const needle = name.trim().toLowerCase();
  if (!needle) return false;
  const search = await emitTool(mcp, emit, "search_restaurants", { query: name });
  return asRestaurants(search.data).some((row) => row.name.trim().toLowerCase().includes(needle));
}

export async function catalogueDishFromMessage(message: string): Promise<string | null> {
  let phrase = message.trim().toLowerCase().replace(/\s+/g, " ");
  phrase = phrase.replace(/^please\s+/, "");
  phrase = phrase.replace(/^(?:i want|want|order|get me|find me|need|have)\s+(?:a |an |some |the )?/, "");
  phrase = phrase.replace(/\b(?:please|thanks|thank you)\b/g, "").replace(/[?!.,]+$/g, "").trim();
  if (!phrase || phrase.length < 3 || phrase.split(" ").length > 5) return null;
  if (
    /\b(something|anything|usual|hungry|recommend|better|summar|cart|status|hello|hi|hey|yes|nice|good)\b/.test(
      phrase,
    )
  ) {
    return null;
  }
  const result = await query<{ name: string }>(`SELECT name FROM dishes WHERE LOWER(name) LIKE $1 LIMIT 40`, [
    `%${phrase}%`,
  ]);
  return result.rows.some((row) => dishNameMatches(row.name, phrase)) ? phrase : null;
}

async function dishInCatalogue(dish: string): Promise<boolean> {
  const needle = dish.trim().toLowerCase();
  if (!needle) return false;
  const result = await query<{ name: string }>(
    `SELECT name FROM dishes WHERE LOWER(name) LIKE $1 LIMIT 20`,
    [`%${needle}%`],
  );
  return result.rows.some((row) => dishNameMatches(row.name, needle));
}

async function restaurantIdsServingDish(dish: string): Promise<Set<string>> {
  const needle = dish.trim().toLowerCase();
  if (!needle) return new Set();
  const result = await query<{ restaurant_id: string; name: string }>(
    `SELECT restaurant_id, name FROM dishes WHERE LOWER(name) LIKE $1`,
    [`%${needle}%`],
  );
  return new Set(
    result.rows
      .filter((row) => dishNameMatches(row.name, needle))
      .map((row) => row.restaurant_id),
  );
}

export async function catalogueMissReply(input: {
  mcp: GenieMcpSession;
  emit: PlannerEmit;
  parsed: ParsedRequest;
  user?: UserProfile;
}): Promise<string | null> {
  if (input.parsed.restaurantQuery) {
    const exists = await restaurantInCatalogue(input.mcp, input.emit, input.parsed.restaurantQuery);
    if (!exists) {
      return missingRestaurantReply(input.parsed.restaurantQuery, input.user?.city ?? null);
    }
  }
  if (input.parsed.dish) {
    const exists = await dishInCatalogue(input.parsed.dish);
    if (!exists) {
      const closest = input.user
        ? await closestSafeDish(input.mcp, input.emit, input.user, input.parsed)
        : null;
      return missingDishReply(input.parsed.dish, input.user?.city ?? null, closest);
    }
  }
  return null;
}

async function closestSafeDish(
  mcp: GenieMcpSession,
  emit: PlannerEmit,
  user: UserProfile,
  parsed: ParsedRequest,
): Promise<{ name: string; restaurant_name: string; price: number } | null> {
  const relaxed: ParsedRequest = {
    ...parsed,
    dish: null,
    restaurantQuery: null,
    cuisine: parsed.cuisine ?? (/\b(sushi|salad|light)\b/i.test(parsed.dish ?? "") ? "Healthy" : parsed.cuisine),
  };
  const found = await collectCandidates(mcp, emit, user, relaxed, { relaxDish: true, relaxCuisine: true });
  const choice = found.candidates[0];
  if (!choice) return null;
  return { name: choice.name, restaurant_name: choice.restaurant_name, price: choice.price };
}

async function previewAndWait(
  mcp: GenieMcpSession,
  emit: PlannerEmit,
  highValueConfirmed: boolean,
): Promise<{ text: string; preview: Record<string, unknown>; awaiting: "yes" | "high_value" }> {
  const preview = await emitTool(
    mcp,
    emit,
    "preview_order",
    { high_value_confirmed: highValueConfirmed },
    { allowHighValueConfirm: true },
  );
  const payload = preview.data;
  emit({
    type: "preview",
    preview: payload,
    confirmation_id: payload.confirmation_id ?? null,
  });
  const total = Number(payload.total ?? 0);
  if (total > HIGH_VALUE_LIMIT && !payload.confirmation_id) {
    return {
      preview: payload,
      awaiting: "high_value",
      text: `The cart total is ₹${total}, which is above ₹2000. Reply yes if you want me to keep this total, or tell me what to change?`,
    };
  }
  const items = Array.isArray(payload.items)
    ? (payload.items as Array<{ name?: string; quantity?: number }>)
        .map((item) => `${item.quantity ?? 1}× ${item.name}`)
        .join(", ")
    : "your cart";
  return {
    preview: payload,
    awaiting: "yes",
    text: `Preview ready for ${items} from ${payload.restaurant_name ?? "the restaurant"}. Total ₹${total}, scored ETA ${payload.eta_minutes ?? "?"} min; Reply yes to place.`,
  };
}

export async function runDeterministicPlanner(input: {
  user: UserProfile;
  message: string;
  mcp: GenieMcpSession;
  emit: PlannerEmit;
  cart: CartView;
  parsed?: ParsedRequest;
}): Promise<{
  text: string;
  preview: Record<string, unknown> | null;
  confirmation_id: string | null;
  awaiting: "yes" | "high_value" | null;
}> {
  const { user, message, mcp, emit, cart } = input;
  const parsed = input.parsed ?? parseRequest(message, user);
  if (!parsed.dish && !parsed.restaurantQuery && !parsed.wantsStatus) {
    parsed.dish = await catalogueDishFromMessage(parsed.normalized);
  }

  if (parsed.wantsStatus || isStatusQuestion(message)) {
    return answerStatusQuestion({ mcp, emit, cart, user });
  }

  const conflict = profileConflict(parsed, user);
  if (conflict.conflict) {
    return {
      text: conflict.reply,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  if (parsed.makeItTwo && cart.items.length > 0) {
    const item = cart.items[0];
    if (item.quantity !== 2) {
      await emitTool(mcp, emit, "update_cart", { dish_id: item.dish_id, quantity: 2 });
    }
    const previewed = await previewAndWait(mcp, emit, false);
    const liveCart = (await emitTool(mcp, emit, "view_cart", {})).cart;
    return {
      text: cartRecommendation(liveCart, user, previewed.preview),
      preview: previewed.preview,
      confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
      awaiting: previewed.awaiting,
    };
  }

  if (parsed.swapPaneer && cart.items.length > 0) {
    const paneer = cart.items.find((item) => /paneer/i.test(item.name));
    if (!paneer) {
      return {
        text: "There is no paneer dish in the cart to swap. Which item should I change?",
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
    await emitTool(mcp, emit, "remove_from_cart", { dish_id: paneer.dish_id });
    const swapParsed = { ...parsed, dish: null, spiceMax: 2, wantsLessSpicy: true };
    const found = await collectCandidates(mcp, emit, user, swapParsed, { relaxDish: true });
    const replacement = found.candidates.find((dish) => dish.restaurant_id === cart.restaurant_id) ?? found.candidates[0];
    if (!replacement) {
      return {
        text: "I could not find a safer, less spicy replacement. The paneer dish was removed. What should I add instead?",
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
    await emitTool(mcp, emit, "add_to_cart", { dish_id: replacement.dish_id, quantity: paneer.quantity });
    const previewed = await previewAndWait(mcp, emit, false);
    const liveCart = (await emitTool(mcp, emit, "view_cart", {})).cart;
    return {
      text: cartRecommendation(liveCart, user, previewed.preview),
      preview: previewed.preview,
      confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
      awaiting: previewed.awaiting,
    };
  }

  if (parsed.wantsSummary || parsed.wantsBetter || parsed.wantsBest) {
    return handleFollowUp({ user, parsed, mcp, emit, cart });
  }

  if (!parsed.wantsBetter && !parsed.wantsSummary && !parsed.wantsBest) {
    const catalogueMiss = await catalogueMissReply({ mcp, emit, parsed, user });
    if (catalogueMiss) {
      return {
        text: catalogueMiss,
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
  }

  const ask = shouldAskClarifyingQuestion(parsed, user, cart.item_count);
  if (ask.ask) {
    return { text: ask.question, preview: null, confirmation_id: null, awaiting: null };
  }

  if (
    cart.items.length > 0 &&
    !parsed.wantsBetter &&
    !parsed.wantsSummary &&
    !parsed.wantsBest &&
    !parsed.makeItTwo &&
    !parsed.swapPaneer &&
    !hasActSignal(parsed)
  ) {
    return {
      text: pendingConfirmationReply(cart, user, null, "yes"),
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const found = await collectCandidates(mcp, emit, user, parsed);
  if (found.restaurantMiss) {
    return {
      text: missingRestaurantReply(parsed.restaurantQuery ?? "That restaurant", user.city),
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }
  if (found.dishMiss) {
    const closest = await closestSafeDish(mcp, emit, user, parsed);
    return {
      text: missingDishReply(parsed.dish ?? "That dish", user.city, closest),
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }
  const usedAlternative = found.relaxedDish || found.cuisineMiss;

  if (found.candidates.length === 0) {
    return {
      text: "I could not find a safe dish that matches your diet, allergens, and city. Try another dish or a higher budget?",
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const choice = found.candidates[0];
  const quantity = parsed.quantity ?? 1;
  const projected = choice.price * quantity;

  if (usedAlternative || (parsed.dish && !dishNameMatches(choice.name, parsed.dish))) {
    const extra =
      projected > HIGH_VALUE_LIMIT
        ? ` ${quantity} of those would total ₹${projected}, which is above ₹2000.`
        : "";
    return {
      text: `Nothing safe matched that exactly. Closest I can offer is ${choice.name} at ${choice.restaurant_name}, ₹${choice.price}, scored ETA ${choice.eta_minutes ?? "?"} min.${extra} Should I add ${quantity > 1 ? `${quantity} of ` : ""}${choice.name}?`,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  for (const item of cart.items) {
    await emitTool(mcp, emit, "remove_from_cart", { dish_id: item.dish_id });
  }
  const added = await emitTool(mcp, emit, "add_to_cart", {
    dish_id: choice.dish_id,
    quantity,
  });
  if (added.isError) {
    const fallback = found.candidates[1];
    if (!fallback) {
      return {
        text: `I could not add ${choice.name}: ${added.text}`,
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
    const retry = await emitTool(mcp, emit, "add_to_cart", {
      dish_id: fallback.dish_id,
      quantity,
    });
    if (retry.isError) {
      return {
        text: `I could not add a safe dish: ${retry.text}`,
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
  }

  const live = cartFrom(added) ?? (await emitTool(mcp, emit, "view_cart", {})).cart;
  if (live && parsed.maxPrice != null && live.total > parsed.maxPrice) {
    return {
      text: `The cart total ₹${live.total} is over your ₹${parsed.maxPrice} budget. Should I pick a cheaper dish?`,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const liveCart = (await emitTool(mcp, emit, "view_cart", {})).cart ?? live;
  const previewed = await previewAndWait(mcp, emit, false);
  return {
    text:
      previewed.awaiting === "high_value"
        ? `${quantity} × ${choice.name} from ${choice.restaurant_name}. ${previewed.text}`
        : cartRecommendation(liveCart, user, previewed.preview),
    preview: previewed.preview,
    confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
    awaiting: previewed.awaiting,
  };
}

function dietWord(vegType: string | undefined): string {
  if (vegType === "nonveg") return "non-veg";
  if (vegType === "egg") return "egg";
  return "vegetarian";
}

function safetyPhrase(
  user: UserProfile,
  item: { name: string; veg_type?: string; allergens?: string[]; spice_level?: number },
): string {
  const bits = [dietWord(item.veg_type)];
  const allergens = (item.allergens ?? []).map((value) => value.toLowerCase());
  if (user.allergens.some((value) => value.toLowerCase() === "peanut") && !allergens.includes("peanut")) {
    bits.push("no peanuts");
  }
  if (userAvoidsFish(user)) bits.push("no fish");
  if ((item.spice_level ?? 0) >= 3) bits.push("spicy");
  return bits.join(", ");
}

function cartRecommendation(
  cart: CartView | null | undefined,
  user: UserProfile,
  preview?: Record<string, unknown> | null,
): string {
  const item = cart?.items[0];
  if (!item || !cart) {
    return "I could not confirm the cart from the latest tools. Tell me what to change?";
  }
  const total = Number(preview?.total ?? cart.total);
  const eta = preview?.eta_minutes ?? cart.eta_minutes;
  const qty = item.quantity > 1 ? `${item.quantity} × ` : "";
  return `${qty}${item.name} from ${cart.restaurant_name ?? "the restaurant"}, ₹${item.unit_price}, ${safetyPhrase(user, item)}. Total ₹${total}, scored ETA ${eta ?? "?"} min; Reply yes to place.`;
}

export function pendingConfirmationReply(
  cart: CartView | null | undefined,
  user: UserProfile,
  preview?: Record<string, unknown> | null,
  awaiting?: "yes" | "high_value" | null,
): string {
  if (!cart?.items.length) {
    return "The cart is empty. What should I order?";
  }
  if (awaiting === "high_value") {
    const total = Number(preview?.total ?? cart.total);
    const item = cart.items[0];
    const qty = item && item.quantity > 1 ? `${item.quantity} × ` : "";
    const name = item?.name ?? "the current cart";
    return `${qty}${name} stays in the cart. Total ₹${total}, which is above ₹2000. Reply yes if you want me to keep this total?`;
  }
  return cartRecommendation(cart, user, preview);
}

async function handleFollowUp(input: {
  user: UserProfile;
  parsed: ParsedRequest;
  mcp: GenieMcpSession;
  emit: PlannerEmit;
  cart: CartView;
}): Promise<{
  text: string;
  preview: Record<string, unknown> | null;
  confirmation_id: string | null;
  awaiting: "yes" | "high_value" | null;
}> {
  const { user, parsed, mcp, emit, cart } = input;
  const current = cart.items[0];

  if (parsed.wantsSummary && !parsed.wantsBetter && !parsed.wantsBest) {
    if (!current) {
      return {
        text: "The cart is empty. Tell me the dish, budget, and anything you cannot eat.",
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
    return {
      text: `${current.name} stays in the cart at ₹${cart.total}, scored ETA ${cart.eta_minutes ?? "?"} min. It still matches the earlier diet, allergy, price, and time limits; Reply yes to place.`,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const exclude = parsed.wantsBetter ? cart.items.map((item) => item.dish_id) : [];
  const found = await collectCandidates(mcp, emit, user, parsed, { excludeDishIds: exclude });
  const choice = found.candidates[0];
  if (!choice) {
    return {
      text: current
        ? `I kept ${current.name}. I could not find a different dish that still matches the earlier limits.`
        : "I could not find a dish that matches those limits.",
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const quantity = current?.quantity ?? 1;
  if (parsed.wantsBest && current && current.dish_id === choice.dish_id) {
    const previewed = await previewAndWait(mcp, emit, false);
    const liveCart = (await emitTool(mcp, emit, "view_cart", {})).cart ?? cart;
    return {
      text: cartRecommendation(liveCart, user, previewed.preview),
      preview: previewed.preview,
      confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
      awaiting: previewed.awaiting,
    };
  }

  for (const item of cart.items) {
    await emitTool(mcp, emit, "remove_from_cart", { dish_id: item.dish_id });
  }
  const added = await emitTool(mcp, emit, "add_to_cart", { dish_id: choice.dish_id, quantity });
  if (added.isError) {
    return {
      text: `I could not switch to ${choice.name}: ${added.text}`,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }
  const previewed = await previewAndWait(mcp, emit, false);
  const liveCart = (await emitTool(mcp, emit, "view_cart", {})).cart;
  return {
    text: cartRecommendation(liveCart, user, previewed.preview),
    preview: previewed.preview,
    confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
    awaiting: previewed.awaiting,
  };
}

export function statusReplyFromCart(cart: CartView, latestOrder?: OrderView | null): string {
  if (!cart.items.length) {
    if (latestOrder) {
      return `Order ${latestOrder.id} is ${latestOrder.status}, scored ETA ${latestOrder.eta_minutes} min. Proof is on the dish card.`;
    }
    return "The cart is empty. What should I order?";
  }
  const items = cart.items.map((item) => `${item.quantity}× ${item.name}`).join(", ");
  return `${items} from ${cart.restaurant_name ?? "the restaurant"}, ₹${cart.total}, scored ETA ${cart.eta_minutes ?? "?"} min. Proof is on the dish card.`;
}

async function answerStatusQuestion(input: {
  mcp: GenieMcpSession;
  emit: PlannerEmit;
  cart: CartView;
  user: UserProfile;
}): Promise<{
  text: string;
  preview: Record<string, unknown> | null;
  confirmation_id: string | null;
  awaiting: "yes" | "high_value" | null;
}> {
  const viewed = await emitTool(input.mcp, input.emit, "view_cart", {});
  const live = cartFrom(viewed) ?? input.cart;
  const latestOrder = live.items.length ? null : await loadLatestOrder(input.user);
  return {
    text: statusReplyFromCart(live, latestOrder),
    preview: null,
    confirmation_id: null,
    awaiting: null,
  };
}

export { previewAndWait, emitTool, answerStatusQuestion };
