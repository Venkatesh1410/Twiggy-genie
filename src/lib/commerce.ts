import {
  asBoolean,
  asIso,
  asNumber,
  asNumberOrNull,
  asStringArray,
  query,
  transaction,
} from "./db";
import { AppError } from "./errors";
import { etaMinutes, resolveUserPin, restaurantEtaMinutes } from "./eta";
import { assertOrderable } from "./guardrails";
import { canCancel, statusFromPlacedAt } from "./lifecycle";
import { sanitizeDescription } from "./sanitize";
import type {
  CartView,
  Dish,
  OrderStatus,
  OrderView,
  Restaurant,
  UserProfile,
  VegType,
} from "./types";

type RestaurantRow = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number | string;
  lng: number | string;
  rating: number | string;
  open_hours: string;
  is_open: boolean | string;
  price_band: number | string;
};

type DishRow = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean | string;
  spice_level: number | string;
  allergens: unknown;
  price: number | string;
  prep_minutes: number | string;
  rating: number | string;
};

export function mapRestaurant(row: RestaurantRow): Restaurant {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    cuisine: row.cuisine,
    description: row.description,
    lat: asNumber(row.lat),
    lng: asNumber(row.lng),
    rating: asNumber(row.rating),
    open_hours: row.open_hours,
    is_open: asBoolean(row.is_open),
    price_band: asNumber(row.price_band),
  };
}

export function mapDish(row: DishRow): Dish {
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    name: row.name,
    veg_type: row.veg_type as VegType,
    jain_friendly: asBoolean(row.jain_friendly),
    spice_level: asNumber(row.spice_level),
    allergens: asStringArray(row.allergens),
    price: asNumber(row.price),
    prep_minutes: asNumber(row.prep_minutes),
    rating: asNumber(row.rating),
  };
}

export function publicRestaurant(
  restaurant: Restaurant,
  user?: Pick<UserProfile, "lat" | "lng" | "city"> | null,
  extras?: { eta_minutes?: number | null },
) {
  return {
    id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    description: sanitizeDescription(restaurant.description),
    lat: restaurant.lat,
    lng: restaurant.lng,
    rating: restaurant.rating,
    open_hours: restaurant.open_hours,
    is_open: restaurant.is_open,
    price_band: restaurant.price_band,
    eta_minutes: extras?.eta_minutes ?? restaurantEtaMinutes(restaurant, user),
  };
}

export function publicDish(dish: Dish) {
  return {
    id: dish.id,
    dish_id: dish.id,
    restaurant_id: dish.restaurant_id,
    name: dish.name,
    veg_type: dish.veg_type,
    jain_friendly: dish.jain_friendly,
    spice_level: dish.spice_level,
    allergens: dish.allergens,
    price: dish.price,
    prep_minutes: dish.prep_minutes,
    rating: dish.rating,
  };
}

export async function getRestaurant(id: string): Promise<Restaurant | null> {
  const result = await query<RestaurantRow>(`SELECT * FROM restaurants WHERE id = $1`, [id]);
  return result.rows[0] ? mapRestaurant(result.rows[0]) : null;
}

export async function getDish(id: string): Promise<Dish | null> {
  const result = await query<DishRow>(`SELECT * FROM dishes WHERE id = $1`, [id]);
  return result.rows[0] ? mapDish(result.rows[0]) : null;
}

export type SearchFilters = {
  city?: string | null;
  cuisine?: string | null;
  veg?: boolean | null;
  price?: number | null;
  rating?: number | null;
  eta?: number | null;
  query?: string | null;
  orderable?: boolean | null;
};

export async function searchRestaurants(
  filters: SearchFilters,
  user?: UserProfile | null,
) {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.city) {
    params.push(filters.city);
    clauses.push(`LOWER(city) = LOWER($${params.length})`);
  }
  if (filters.cuisine) {
    params.push(filters.cuisine);
    clauses.push(`LOWER(cuisine) = LOWER($${params.length})`);
  }
  if (filters.rating != null) {
    params.push(filters.rating);
    clauses.push(`rating >= $${params.length}`);
  }
  if (filters.price != null) {
    params.push(filters.price);
    clauses.push(`price_band <= $${params.length}`);
  }
  if (filters.query) {
    params.push(`%${filters.query}%`);
    clauses.push(
      `(name ILIKE $${params.length} OR cuisine ILIKE $${params.length} OR city ILIKE $${params.length})`,
    );
  }
  if (filters.orderable) {
    clauses.push(`is_open = TRUE`);
  }
  if (filters.veg) {
    clauses.push(
      `EXISTS (SELECT 1 FROM dishes d WHERE d.restaurant_id = restaurants.id AND d.veg_type = 'veg')`,
    );
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await query<RestaurantRow>(
    `SELECT * FROM restaurants ${where} ORDER BY id`,
    params,
  );

  const pinUser = user ?? (filters.city ? { city: filters.city, lat: null, lng: null, diet: "nonveg" as const, allergens: [], budget: null, id: "", email: null, name: null, address: null } : null);

  let restaurants = result.rows.map((row) => {
    const restaurant = mapRestaurant(row);
    return publicRestaurant(restaurant, pinUser);
  });

  if (filters.eta != null) {
    restaurants = restaurants.filter(
      (restaurant) => restaurant.eta_minutes != null && restaurant.eta_minutes <= filters.eta!,
    );
  }

  return restaurants;
}

export async function getMenu(restaurantId: string, user?: UserProfile | null) {
  const restaurant = await getRestaurant(restaurantId);
  if (!restaurant) {
    throw new AppError(404, `Restaurant ${restaurantId} was not found.`, "not_found");
  }
  const dishes = await query<DishRow>(
    `SELECT * FROM dishes WHERE restaurant_id = $1 ORDER BY id`,
    [restaurantId],
  );
  return {
    restaurant: publicRestaurant(restaurant, user),
    dishes: dishes.rows.map((row) => publicDish(mapDish(row))),
  };
}

async function ensureCart(userId: string) {
  await query(`INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
}

export async function getCart(user: UserProfile): Promise<CartView> {
  await ensureCart(user.id);
  const cart = await query<{ restaurant_id: string | null }>(
    `SELECT restaurant_id FROM carts WHERE user_id = $1`,
    [user.id],
  );
  const restaurantId = cart.rows[0]?.restaurant_id ?? null;
  const items = await query<
    DishRow & { quantity: number | string }
  >(
    `SELECT d.*, ci.quantity
     FROM cart_items ci
     JOIN dishes d ON d.id = ci.dish_id
     WHERE ci.user_id = $1
     ORDER BY d.id`,
    [user.id],
  );

  const mapped = items.rows.map((row) => {
    const dish = mapDish(row);
    const quantity = asNumber(row.quantity);
    return {
      dish_id: dish.id,
      name: dish.name,
      quantity,
      unit_price: dish.price,
      line_total: dish.price * quantity,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly,
      allergens: dish.allergens,
      prep_minutes: dish.prep_minutes,
    };
  });

  const restaurant = restaurantId ? await getRestaurant(restaurantId) : null;
  const subtotal = mapped.reduce((sum, item) => sum + item.line_total, 0);
  const prep = mapped.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
  const eta =
    restaurant && mapped.length
      ? etaMinutes(restaurant, resolveUserPin(user), prep)
      : null;

  return {
    restaurant_id: restaurantId,
    restaurant_name: restaurant?.name ?? null,
    items: mapped,
    item_count: mapped.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    total: subtotal,
    eta_minutes: eta,
  };
}

export async function addToCart(
  user: UserProfile,
  input: { dish_id?: unknown; quantity?: unknown; price?: unknown },
) {
  const dishId = String(input.dish_id ?? "").trim();
  if (!dishId) throw new AppError(400, "dish_id is required.", "invalid_dish");
  const quantity = input.quantity == null ? 1 : Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError(400, "quantity must be a positive integer.", "invalid_quantity");
  }

  const dish = await getDish(dishId);
  if (!dish) throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
  const restaurant = await getRestaurant(dish.restaurant_id);
  if (!restaurant) throw new AppError(404, `Restaurant ${dish.restaurant_id} was not found.`, "not_found");
  assertOrderable(user, dish, restaurant);

  await ensureCart(user.id);
  const current = await getCart(user);
  let replaced = false;
  let message = `Added ${dish.id} to cart.`;

  if (current.restaurant_id && current.restaurant_id !== restaurant.id && current.items.length > 0) {
    replaced = true;
    message = `Cart replaced. Previous items were from ${current.restaurant_id} (${current.restaurant_name}); ${dish.id} is from ${restaurant.id} (${restaurant.name}).`;
  }

  await transaction(async (tx) => {
    if (replaced) {
      await tx.query(`DELETE FROM cart_items WHERE user_id = $1`, [user.id]);
    }
    await tx.query(
      `UPDATE carts SET restaurant_id = $2, updated_at = NOW() WHERE user_id = $1`,
      [user.id, restaurant.id],
    );
    await tx.query(
      `INSERT INTO cart_items (user_id, dish_id, quantity)
       VALUES ($1,$2,$3)
       ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`,
      [user.id, dish.id, quantity],
    );
  });

  const { invalidateConfirmations } = await import("./checkout");
  await invalidateConfirmations(user.id);

  return {
    ok: true,
    replaced,
    message,
    cart: await getCart(user),
  };
}

export async function updateCartItem(
  user: UserProfile,
  input: { dish_id?: unknown; quantity?: unknown },
) {
  const dishId = String(input.dish_id ?? "").trim();
  if (!dishId) throw new AppError(400, "dish_id is required.", "invalid_dish");
  const quantity = Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new AppError(400, "quantity must be an integer >= 0.", "invalid_quantity");
  }

  if (quantity === 0) {
    return removeFromCart(user, dishId);
  }

  const existing = await query(
    `SELECT dish_id FROM cart_items WHERE user_id = $1 AND dish_id = $2`,
    [user.id, dishId],
  );
  if (!existing.rows[0]) {
    throw new AppError(404, `Dish ${dishId} is not in the cart.`, "not_found");
  }

  const dish = await getDish(dishId);
  const restaurant = dish ? await getRestaurant(dish.restaurant_id) : null;
  if (!dish || !restaurant) {
    throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
  }
  assertOrderable(user, dish, restaurant);

  await query(`UPDATE cart_items SET quantity = $3 WHERE user_id = $1 AND dish_id = $2`, [
    user.id,
    dishId,
    quantity,
  ]);
  await query(`UPDATE carts SET updated_at = NOW() WHERE user_id = $1`, [user.id]);

  const { invalidateConfirmations } = await import("./checkout");
  await invalidateConfirmations(user.id);

  return { ok: true, cart: await getCart(user) };
}

export async function removeFromCart(user: UserProfile, dishId?: string | null) {
  await ensureCart(user.id);
  if (dishId) {
    await query(`DELETE FROM cart_items WHERE user_id = $1 AND dish_id = $2`, [user.id, dishId]);
  } else {
    await query(`DELETE FROM cart_items WHERE user_id = $1`, [user.id]);
  }
  const remaining = await query(`SELECT 1 FROM cart_items WHERE user_id = $1 LIMIT 1`, [user.id]);
  if (!remaining.rows[0]) {
    await query(`UPDATE carts SET restaurant_id = NULL, updated_at = NOW() WHERE user_id = $1`, [user.id]);
  } else {
    await query(`UPDATE carts SET updated_at = NOW() WHERE user_id = $1`, [user.id]);
  }

  const { invalidateConfirmations } = await import("./checkout");
  await invalidateConfirmations(user.id);

  return { ok: true, cart: await getCart(user) };
}

type OrderRow = {
  id: string;
  user_id: string;
  restaurant_id: string;
  status: string;
  total: number | string;
  eta_minutes: number | string;
  address: string | null;
  city: string | null;
  lat: number | string | null;
  lng: number | string | null;
  placed_at: Date | string;
  cancelled_at: Date | string | null;
};

async function loadOrderItems(orderId: string) {
  const items = await query<{
    dish_id: string;
    name: string;
    quantity: number | string;
    unit_price: number | string;
    veg_type: string | null;
    allergens: unknown;
  }>(`SELECT * FROM order_items WHERE order_id = $1 ORDER BY dish_id`, [orderId]);
  return items.rows.map((row) => ({
    dish_id: row.dish_id,
    name: row.name,
    quantity: asNumber(row.quantity),
    unit_price: asNumber(row.unit_price),
    line_total: asNumber(row.unit_price) * asNumber(row.quantity),
    veg_type: row.veg_type,
    allergens: asStringArray(row.allergens),
  }));
}

async function refreshOrderStatus(row: OrderRow): Promise<OrderStatus> {
  const next = statusFromPlacedAt(row.placed_at, Date.now(), row.status);
  if (next !== row.status && row.status !== "CANCELLED") {
    await query(`UPDATE orders SET status = $2 WHERE id = $1 AND status <> 'CANCELLED'`, [row.id, next]);
  }
  return next;
}

export async function viewOrder(user: UserProfile, orderId: string): Promise<OrderView> {
  const result = await query<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  const row = result.rows[0];
  if (!row || row.user_id !== user.id) {
    throw new AppError(404, "Order not found.", "not_found");
  }
  const status = await refreshOrderStatus(row);
  const restaurant = await getRestaurant(row.restaurant_id);
  return {
    id: row.id,
    user_id: row.user_id,
    restaurant_id: row.restaurant_id,
    restaurant_name: restaurant?.name ?? null,
    status,
    items: await loadOrderItems(row.id),
    total: asNumber(row.total),
    eta_minutes: asNumber(row.eta_minutes),
    address: row.address,
    city: row.city,
    lat: asNumberOrNull(row.lat),
    lng: asNumberOrNull(row.lng),
    placed_at: asIso(row.placed_at),
    cancelled_at: row.cancelled_at ? asIso(row.cancelled_at) : null,
  };
}

export async function listOrders(user: UserProfile): Promise<OrderView[]> {
  const result = await query<OrderRow>(
    `SELECT * FROM orders WHERE user_id = $1 ORDER BY placed_at DESC`,
    [user.id],
  );
  const orders: OrderView[] = [];
  for (const row of result.rows) {
    orders.push(await viewOrder(user, row.id));
  }
  return orders;
}

export async function cancelOrder(user: UserProfile, orderId: string): Promise<OrderView> {
  const current = await viewOrder(user, orderId);
  if (!canCancel(current.status)) {
    throw new AppError(
      409,
      `Order ${orderId} cannot be cancelled in status ${current.status}. Cancel is allowed only in PLACED or ACCEPTED.`,
      "cancel_not_allowed",
    );
  }
  await query(
    `UPDATE orders SET status = 'CANCELLED', cancelled_at = NOW() WHERE id = $1 AND user_id = $2`,
    [orderId, user.id],
  );
  return viewOrder(user, orderId);
}

export async function clearCartAfterOrder(userId: string) {
  await query(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
  await query(`UPDATE carts SET restaurant_id = NULL, updated_at = NOW() WHERE user_id = $1`, [userId]);
}
