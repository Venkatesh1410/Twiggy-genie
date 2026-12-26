import { AppError } from "./errors";
import type { Diet, Dish, Restaurant, UserProfile } from "./types";

export type GuardUser = Pick<UserProfile, "diet" | "allergens" | "budget">;

export function assertWithinBudget(user: Pick<UserProfile, "budget">, total: number): void {
  if (user.budget == null) return;
  if (total > user.budget) {
    throw new AppError(
      409,
      `Cart total ₹${total} exceeds the saved budget of ₹${user.budget}.`,
      "budget",
    );
  }
}

function normalizeAllergen(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function dishAllergens(dish: Pick<Dish, "allergens">): string[] {
  return (dish.allergens ?? []).map(normalizeAllergen);
}

function userAllergens(user: GuardUser): string[] {
  return (user.allergens ?? []).map(normalizeAllergen);
}

/**
 * Diet and allergen gate used by REST, and later by MCP / Genie.
 * veg: veg only
 * jain: jain_friendly only
 * eggetarian: veg or egg, never nonveg
 * nonveg: any dish, still blocked by allergens
 * never add a dish containing any user allergen
 */
export function dishAllowed(
  user: GuardUser,
  dish: Pick<Dish, "veg_type" | "jain_friendly" | "allergens" | "id" | "name">,
): { ok: true } | { ok: false; reason: string } {
  const diet: Diet = user.diet ?? "nonveg";
  const blocked = userAllergens(user);
  const present = dishAllergens(dish);
  const hit = present.find((allergen) => blocked.includes(allergen));
  if (hit) {
    return {
      ok: false,
      reason: `Dish ${dish.id} (${dish.name}) contains ${hit}, which is on the user allergen list.`,
    };
  }

  if (diet === "veg" && dish.veg_type !== "veg") {
    return {
      ok: false,
      reason: `Dish ${dish.id} (${dish.name}) is ${dish.veg_type}; a veg diet can only add veg dishes.`,
    };
  }

  if (diet === "jain" && !dish.jain_friendly) {
    return {
      ok: false,
      reason: `Dish ${dish.id} (${dish.name}) is not jain_friendly.`,
    };
  }

  if (diet === "eggetarian" && dish.veg_type === "nonveg") {
    return {
      ok: false,
      reason: `Dish ${dish.id} (${dish.name}) is nonveg; an eggetarian diet cannot add nonveg dishes.`,
    };
  }

  return { ok: true };
}

export function assertOrderable(
  user: GuardUser,
  dish: Pick<Dish, "veg_type" | "jain_friendly" | "allergens" | "id" | "name" | "restaurant_id">,
  restaurant: Pick<Restaurant, "id" | "name" | "is_open">,
): void {
  if (!restaurant.is_open) {
    throw new AppError(
      409,
      `Restaurant ${restaurant.id} (${restaurant.name}) is closed and cannot take orders.`,
      "restaurant_closed",
    );
  }
  if (dish.restaurant_id !== restaurant.id) {
    throw new AppError(400, `Dish ${dish.id} does not belong to restaurant ${restaurant.id}.`, "dish_mismatch");
  }
  const allowed = dishAllowed(user, dish);
  if (!allowed.ok) {
    throw new AppError(409, allowed.reason, "guardrail");
  }
}
