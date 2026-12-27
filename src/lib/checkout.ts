import { createHash } from "node:crypto";
import { liveProfile, newId } from "./auth";
import { getCart, getRestaurant } from "./commerce";
import { query, transaction } from "./db";
import { AppError } from "./errors";
import { etaMinutes, resolveUserPin } from "./eta";
import { assertOrderable, assertWithinBudget } from "./guardrails";
import { getMapProof } from "./map-proof";
import type { CartView, UserProfile } from "./types";

const HIGH_VALUE_LIMIT = 2000;

export function confirmationTtlMs(): number {
  const minutes = Number(process.env.CONFIRMATION_TTL_MINUTES ?? 10);
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60 * 1000;
}

export function cartHash(cart: CartView): string {
  const payload = {
    restaurant_id: cart.restaurant_id,
    items: cart.items
      .map((item) => ({ dish_id: item.dish_id, quantity: item.quantity, unit_price: item.unit_price }))
      .sort((a, b) => a.dish_id.localeCompare(b.dish_id)),
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function profileHash(user: UserProfile): string {
  const payload = {
    address: user.address,
    city: user.city,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: [...user.allergens].map((item) => item.toLowerCase()).sort(),
    budget: user.budget,
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export async function invalidateConfirmations(userId: string): Promise<void> {
  await query(
    `UPDATE confirmations
     SET expires_at = NOW()
     WHERE user_id = $1 AND used_at IS NULL AND expires_at > NOW()`,
    [userId],
  );
}

async function assertCartOrderable(user: UserProfile, cart: CartView) {
  if (!cart.items.length || !cart.restaurant_id) {
    throw new AppError(400, "Cart is empty.", "empty_cart");
  }
  const restaurant = await getRestaurant(cart.restaurant_id);
  if (!restaurant) {
    throw new AppError(404, `Restaurant ${cart.restaurant_id} was not found.`, "not_found");
  }
  for (const item of cart.items) {
    assertOrderable(
      user,
      {
        id: item.dish_id,
        name: item.name,
        veg_type: item.veg_type,
        jain_friendly: item.jain_friendly,
        allergens: item.allergens,
        restaurant_id: cart.restaurant_id,
      },
      restaurant,
    );
  }
  return restaurant;
}

export async function previewOrder(
  user: UserProfile,
  input: { high_value_confirmed?: unknown } = {},
) {
  user = await liveProfile(user);
  const cart = await getCart(user);
  const restaurant = await assertCartOrderable(user, cart);
  assertWithinBudget(user, cart.total);
  const highValue = cart.total > HIGH_VALUE_LIMIT;
  const highValueConfirmed = input.high_value_confirmed === true;
  if (highValue && !highValueConfirmed) {
    return {
      confirmation_id: null,
      expires_at: null,
      restaurant_id: cart.restaurant_id,
      restaurant_name: cart.restaurant_name,
      items: cart.items,
      subtotal: cart.subtotal,
      total: cart.total,
      eta_minutes: cart.eta_minutes,
      map_proof: cart.map_proof,
      address: user.address,
      city: user.city,
      lat: user.lat,
      lng: user.lng,
      requires_high_value_confirmation: true,
      high_value_confirmed: false,
      can_place: false,
      message:
        "Order total exceeds 2000. Preview again with high_value_confirmed true to receive a confirmation_id.",
    };
  }

  const id = newId("cfm");
  const expires = new Date(Date.now() + confirmationTtlMs());
  await query(
    `INSERT INTO confirmations (
       id, user_id, cart_hash, profile_hash, total, high_value_confirmed, expires_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      id,
      user.id,
      cartHash(cart),
      profileHash(user),
      cart.total,
      highValue ? highValueConfirmed : false,
      expires.toISOString(),
    ],
  );

  const prep = cart.items.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
  return {
    confirmation_id: id,
    expires_at: expires.toISOString(),
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name,
    items: cart.items,
    subtotal: cart.subtotal,
    total: cart.total,
    eta_minutes: etaMinutes(restaurant, resolveUserPin(user), prep),
    map_proof: cart.map_proof,
    address: user.address,
    city: user.city,
    lat: user.lat,
    lng: user.lng,
    requires_high_value_confirmation: highValue,
    high_value_confirmed: highValue ? highValueConfirmed : false,
    can_place: true,
    message: "Preview ready. Place the order with this confirmation_id.",
  };
}

export async function placeOrder(
  user: UserProfile,
  input: { confirmation_id?: unknown; high_value_confirmed?: unknown },
) {
  user = await liveProfile(user);
  const confirmationId = String(input.confirmation_id ?? "").trim();
  if (!confirmationId) {
    throw new AppError(400, "confirmation_id is required.", "missing_confirmation");
  }

  const existing = await query<{
    user_id: string;
    used_at: Date | string | null;
    expires_at: Date | string;
  }>(`SELECT user_id, used_at, expires_at FROM confirmations WHERE id = $1`, [confirmationId]);
  const previewed = existing.rows[0];
  if (!previewed || previewed.user_id !== user.id) {
    throw new AppError(404, "confirmation_id is invalid.", "invalid_confirmation");
  }
  if (previewed.used_at) {
    throw new AppError(409, "confirmation_id has already been used.", "confirmation_used");
  }
  if (new Date(previewed.expires_at).getTime() <= Date.now()) {
    throw new AppError(409, "confirmation_id has expired or was invalidated.", "confirmation_expired");
  }

  const cart = await getCart(user);
  const restaurant = await assertCartOrderable(user, cart);
  assertWithinBudget(user, cart.total);

  return transaction(async (tx) => {
    const locked = await tx.query<{
      id: string;
      user_id: string;
      cart_hash: string;
      profile_hash: string;
      total: number | string;
      high_value_confirmed: boolean;
      expires_at: Date | string;
      used_at: Date | string | null;
      order_id: string | null;
    }>(`SELECT * FROM confirmations WHERE id = $1 FOR UPDATE`, [confirmationId]);
    const confirmation = locked.rows[0];
    if (!confirmation || confirmation.user_id !== user.id) {
      throw new AppError(404, "confirmation_id is invalid.", "invalid_confirmation");
    }
    if (confirmation.used_at) {
      throw new AppError(409, "confirmation_id has already been used.", "confirmation_used");
    }
    if (new Date(confirmation.expires_at).getTime() <= Date.now()) {
      throw new AppError(409, "confirmation_id has expired or was invalidated.", "confirmation_expired");
    }
    if (confirmation.cart_hash !== cartHash(cart) || confirmation.profile_hash !== profileHash(user)) {
      throw new AppError(
        409,
        "Cart, address, diet, or allergens changed after preview. Request a new confirmation_id.",
        "confirmation_stale",
      );
    }
    if (cart.total > HIGH_VALUE_LIMIT && !confirmation.high_value_confirmed) {
      throw new AppError(
        409,
        "Order total exceeds 2000. Preview again with high_value_confirmed true.",
        "high_value_required",
      );
    }

    const orderId = newId("ord");
    const prep = cart.items.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
    const eta = etaMinutes(restaurant, resolveUserPin(user), prep) ?? prep + 8;

    const marked = await tx.query<{ id: string }>(
      `UPDATE confirmations
       SET used_at = NOW(), order_id = $2
       WHERE id = $1 AND used_at IS NULL
       RETURNING id`,
      [confirmationId, orderId],
    );
    if (!marked.rows[0]) {
      throw new AppError(409, "confirmation_id has already been used.", "confirmation_used");
    }

    await tx.query(
      `INSERT INTO orders (
         id, user_id, restaurant_id, status, total, eta_minutes, address, city, lat, lng, confirmation_id
       ) VALUES ($1,$2,$3,'PLACED',$4,$5,$6,$7,$8,$9,$10)`,
      [
        orderId,
        user.id,
        restaurant.id,
        cart.total,
        eta,
        user.address,
        user.city,
        user.lat,
        user.lng,
        confirmationId,
      ],
    );

    for (const item of cart.items) {
      await tx.query(
        `INSERT INTO order_items (order_id, dish_id, name, quantity, unit_price, veg_type, allergens)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [
          orderId,
          item.dish_id,
          item.name,
          item.quantity,
          item.unit_price,
          item.veg_type,
          JSON.stringify(item.allergens),
        ],
      );
    }

    await tx.query(`DELETE FROM cart_items WHERE user_id = $1`, [user.id]);
    await tx.query(`UPDATE carts SET restaurant_id = NULL, updated_at = NOW() WHERE user_id = $1`, [
      user.id,
    ]);

    return {
      order: {
        id: orderId,
        user_id: user.id,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        status: "PLACED" as const,
        items: cart.items.map((item) => ({
          dish_id: item.dish_id,
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          line_total: item.line_total,
          veg_type: item.veg_type,
          allergens: item.allergens,
        })),
        total: cart.total,
        eta_minutes: eta,
        address: user.address,
        city: user.city,
        lat: user.lat,
        lng: user.lng,
        placed_at: new Date().toISOString(),
        cancelled_at: null,
        map_proof: await getMapProof({
          restaurantId: restaurant.id,
          restaurantPin: { lat: restaurant.lat, lng: restaurant.lng },
          userPin: resolveUserPin(user),
          prepMinutes: prep,
          scoredEtaMinutes: eta,
        }),
      },
    };
  });
}

export { HIGH_VALUE_LIMIT };
