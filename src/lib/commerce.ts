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
import { liveProfile } from "./auth";
import { etaMinutes, resolveUserPin, restaurantEtaMinutes } from "./eta";
import { assertOrderable, assertWithinBudget } from "./guardrails";
import { getMapProof } from "./map-proof";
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

async function getDishWithRestaurant(
  dishId: string,
): Promise<{ dish: Dish; restaurant: Restaurant } | null> {
  const result = await query<{
    dish_id: string;
    restaurant_id: string;
    dish_name: string;
    veg_type: string;
    jain_friendly: boolean | string;
    spice_level: number | string;
    allergens: unknown;
    price: number | string;
    prep_minutes: number | string;
    dish_rating: number | string;
    restaurant_pk: string;
    restaurant_name: string;
    city: string;
    cuisine: string;
    description: string;
    lat: number | string;
    lng: number | string;
    restaurant_rating: number | string;
    open_hours: string;
    is_open: boolean | string;
    price_band: number | string;
  }>(
    `SELECT
       d.id AS dish_id,
       d.restaurant_id,
       d.name AS dish_name,
       d.veg_type,
       d.jain_friendly,
       d.spice_level,
       d.allergens,
       d.price,
       d.prep_minutes,
       d.rating AS dish_rating,
       r.id AS restaurant_pk,
       r.name AS restaurant_name,
       r.city,
       r.cuisine,
       r.description,
       r.lat,
       r.lng,
       r.rating AS restaurant_rating,
       r.open_hours,
       r.is_open,
       r.price_band
     FROM dishes d
     JOIN restaurants r ON r.id = d.restaurant_id
     WHERE d.id = $1`,
    [dishId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    dish: mapDish({
      id: row.dish_id,
      restaurant_id: row.restaurant_id,
      name: row.dish_name,
      veg_type: row.veg_type,
      jain_friendly: row.jain_friendly,
      spice_level: row.spice_level,
      allergens: row.allergens,
      price: row.price,
      prep_minutes: row.prep_minutes,
      rating: row.dish_rating,
    }),
    restaurant: mapRestaurant({
      id: row.restaurant_pk,
      name: row.restaurant_name,
      city: row.city,
      cuisine: row.cuisine,
      description: row.description,
      lat: row.lat,
      lng: row.lng,
      rating: row.restaurant_rating,
      open_hours: row.open_hours,
      is_open: row.is_open,
      price_band: row.price_band,
    }),
  };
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

  const live = user ? await liveProfile(user) : null;
  const pinUser = live ?? (filters.city ? { city: filters.city, lat: null, lng: null, diet: "nonveg" as const, allergens: [], budget: null, id: "", email: null, name: null, address: null } : null);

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
  const live = user ? await liveProfile(user) : null;
  const dishes = await query<DishRow>(
    `SELECT * FROM dishes WHERE restaurant_id = $1 ORDER BY id`,
    [restaurantId],
  );
  return {
    restaurant: publicRestaurant(restaurant, live),
    dishes: dishes.rows.map((row) => publicDish(mapDish(row))),
  };
}

async function ensureCart(userId: string) {
  await query(`INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
}

function parseCartItems(value: unknown): Array<DishRow & { quantity: number | string }> {
  if (Array.isArray(value)) return value as Array<DishRow & { quantity: number | string }>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as Array<DishRow & { quantity: number | string }>) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getCart(user: UserProfile): Promise<CartView> {
  user = await liveProfile(user);
  const result = await query<{
    restaurant_id: string | null;
    restaurant_name: string | null;
    lat: number | string | null;
    lng: number | string | null;
    items: unknown;
  }>(
    `WITH ensured AS (
       INSERT INTO carts (user_id) VALUES ($1)
       ON CONFLICT (user_id) DO UPDATE SET user_id = carts.user_id
       RETURNING user_id, restaurant_id
     )
     SELECT
       c.restaurant_id,
       r.name AS restaurant_name,
       r.lat,
       r.lng,
       COALESCE(
         json_agg(
           json_build_object(
             'id', d.id,
             'restaurant_id', d.restaurant_id,
             'name', d.name,
             'veg_type', d.veg_type,
             'jain_friendly', d.jain_friendly,
             'spice_level', d.spice_level,
             'allergens', d.allergens,
             'price', d.price,
             'prep_minutes', d.prep_minutes,
             'rating', d.rating,
             'quantity', ci.quantity
           )
           ORDER BY d.id
         ) FILTER (WHERE d.id IS NOT NULL),
         '[]'::json
       ) AS items
     FROM ensured c
     LEFT JOIN restaurants r ON r.id = c.restaurant_id
     LEFT JOIN cart_items ci ON ci.user_id = c.user_id
     LEFT JOIN dishes d ON d.id = ci.dish_id
     GROUP BY c.restaurant_id, r.name, r.lat, r.lng`,
    [user.id],
  );

  const row = result.rows[0];
  const restaurantId = row?.restaurant_id ?? null;
  const mapped = parseCartItems(row?.items).map((item) => {
    const dish = mapDish(item);
    const quantity = asNumber(item.quantity);
    return {
      dish_id: dish.id,
      name: dish.name,
      quantity,
      unit_price: dish.price,
      line_total: dish.price * quantity,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly,
      allergens: dish.allergens,
      spice_level: dish.spice_level,
      prep_minutes: dish.prep_minutes,
    };
  });

  const restaurant =
    restaurantId && row?.lat != null && row?.lng != null
      ? ({
          id: restaurantId,
          name: row.restaurant_name ?? restaurantId,
          lat: asNumber(row.lat),
          lng: asNumber(row.lng),
        } as Restaurant)
      : null;
  const subtotal = mapped.reduce((sum, item) => sum + item.line_total, 0);
  const prep = mapped.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
  const pin = resolveUserPin(user);
  const eta =
    restaurant && mapped.length
      ? etaMinutes(restaurant, pin, prep)
      : null;
  const map_proof =
    restaurant && mapped.length
      ? await getMapProof({
          restaurantId: restaurant.id,
          restaurantPin: { lat: restaurant.lat, lng: restaurant.lng },
          userPin: pin,
          prepMinutes: prep,
          scoredEtaMinutes: eta,
        })
      : null;

  return {
    restaurant_id: restaurantId,
    restaurant_name: row?.restaurant_name ?? null,
    items: mapped,
    item_count: mapped.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    total: subtotal,
    eta_minutes: eta,
    map_proof,
  };
}

export async function addToCart(
  user: UserProfile,
  input: { dish_id?: unknown; quantity?: unknown; price?: unknown },
) {
  user = await liveProfile(user);
  const dishId = String(input.dish_id ?? "").trim();
  if (!dishId) throw new AppError(400, "dish_id is required.", "invalid_dish");
  const quantity = input.quantity == null ? 1 : Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError(400, "quantity must be a positive integer.", "invalid_quantity");
  }

  const loaded = await getDishWithRestaurant(dishId);
  if (!loaded) throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
  const { dish, restaurant } = loaded;
  assertOrderable(user, dish, restaurant);

  const currentCart = await getCart(user);
  const replacing =
    Boolean(currentCart.restaurant_id) &&
    currentCart.restaurant_id !== restaurant.id &&
    currentCart.items.length > 0;
  const existingQty = replacing
    ? 0
    : (currentCart.items.find((item) => item.dish_id === dish.id)?.quantity ?? 0);
  const nextTotal =
    (replacing ? 0 : currentCart.total) - existingQty * dish.price + (existingQty + quantity) * dish.price;
  assertWithinBudget(user, nextTotal);

  const mutation = await transaction(async (tx) => {
    const current = await tx.query<{
      restaurant_id: string | null;
      restaurant_name: string | null;
      item_count: number | string;
    }>(
      `WITH ensured AS (
         INSERT INTO carts (user_id) VALUES ($1)
         ON CONFLICT (user_id) DO UPDATE SET user_id = carts.user_id
         RETURNING user_id, restaurant_id
       )
       SELECT c.restaurant_id, r.name AS restaurant_name, COUNT(ci.dish_id)::int AS item_count
       FROM ensured c
       LEFT JOIN restaurants r ON r.id = c.restaurant_id
       LEFT JOIN cart_items ci ON ci.user_id = c.user_id
       GROUP BY c.restaurant_id, r.name`,
      [user.id],
    );
    const currentRestaurantId = current.rows[0]?.restaurant_id ?? null;
    const currentCount = asNumber(current.rows[0]?.item_count ?? 0);
    const replaced =
      Boolean(currentRestaurantId) && currentRestaurantId !== restaurant.id && currentCount > 0;
    if (replaced) {
      await tx.query(`DELETE FROM cart_items WHERE user_id = $1`, [user.id]);
    }
    await tx.query(
      `WITH updated AS (
         UPDATE carts SET restaurant_id = $2, updated_at = NOW() WHERE user_id = $1
       ), upserted AS (
         INSERT INTO cart_items (user_id, dish_id, quantity)
         VALUES ($1,$3,$4)
         ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity
       )
       UPDATE confirmations
       SET expires_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL AND expires_at > NOW()`,
      [user.id, restaurant.id, dish.id, quantity],
    );
    return {
      replaced,
      previousId: currentRestaurantId,
      previousName: current.rows[0]?.restaurant_name ?? currentRestaurantId,
    };
  });

  const message = mutation.replaced
    ? `Cart replaced. Previous items were from ${mutation.previousId} (${mutation.previousName}); ${dish.id} is from ${restaurant.id} (${restaurant.name}).`
    : `Added ${dish.id} to cart.`;

  return {
    ok: true,
    replaced: mutation.replaced,
    message,
    cart: await getCart(user),
  };
}

export async function updateCartItem(
  user: UserProfile,
  input: { dish_id?: unknown; quantity?: unknown },
) {
  user = await liveProfile(user);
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

  const loaded = await getDishWithRestaurant(dishId);
  if (!loaded) {
    throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
  }
  assertOrderable(user, loaded.dish, loaded.restaurant);

  const currentCart = await getCart(user);
  const currentItem = currentCart.items.find((item) => item.dish_id === dishId);
  const nextTotal = currentCart.total - (currentItem?.line_total ?? 0) + loaded.dish.price * quantity;
  assertWithinBudget(user, nextTotal);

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

async function orderPrepMinutes(orderId: string): Promise<number> {
  const result = await query<{ prep_minutes: number | string | null }>(
    `SELECT MAX(d.prep_minutes) AS prep_minutes
     FROM order_items oi
     JOIN dishes d ON d.id = oi.dish_id
     WHERE oi.order_id = $1`,
    [orderId],
  );
  return asNumber(result.rows[0]?.prep_minutes ?? 0);
}

async function orderMapProof(
  user: UserProfile,
  row: OrderRow,
  prepMinutes: number,
) {
  const restaurant = await getRestaurant(row.restaurant_id);
  return mapProofForOrder(user, row, restaurant ?? undefined, prepMinutes);
}

type OrderItemRow = {
  order_id?: string;
  dish_id: string;
  name: string;
  quantity: number | string;
  unit_price: number | string;
  veg_type: string | null;
  allergens: unknown;
};

function mapOrderItem(row: OrderItemRow) {
  return {
    dish_id: row.dish_id,
    name: row.name,
    quantity: asNumber(row.quantity),
    unit_price: asNumber(row.unit_price),
    line_total: asNumber(row.unit_price) * asNumber(row.quantity),
    veg_type: row.veg_type,
    allergens: asStringArray(row.allergens),
  };
}

async function loadOrderItems(orderId: string) {
  const items = await query<OrderItemRow>(
    `SELECT * FROM order_items WHERE order_id = $1 ORDER BY dish_id`,
    [orderId],
  );
  return items.rows.map(mapOrderItem);
}

async function restaurantsByIds(ids: string[]): Promise<Map<string, Restaurant>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const placeholders = unique.map((_, index) => `$${index + 1}`).join(", ");
  const result = await query<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id IN (${placeholders})`,
    unique,
  );
  return new Map(result.rows.map((row) => [row.id, mapRestaurant(row)]));
}

async function mapProofForOrder(
  user: UserProfile,
  row: OrderRow,
  restaurant: Restaurant | undefined,
  prepMinutes: number,
) {
  if (!restaurant) return null;
  const pin = resolveUserPin({
    lat: asNumberOrNull(row.lat) ?? user.lat,
    lng: asNumberOrNull(row.lng) ?? user.lng,
    city: row.city ?? user.city,
  });
  return getMapProof({
    restaurantId: restaurant.id,
    restaurantPin: { lat: restaurant.lat, lng: restaurant.lng },
    userPin: pin,
    prepMinutes,
    scoredEtaMinutes: asNumber(row.eta_minutes),
  });
}

function orderViewFromRow(
  user: UserProfile,
  row: OrderRow & { restaurant_name: string | null },
  items: ReturnType<typeof mapOrderItem>[],
  mapProof: OrderView["map_proof"],
): OrderView {
  return {
    id: row.id,
    user_id: row.user_id,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
    status: computedOrderStatus(row),
    items,
    total: asNumber(row.total),
    eta_minutes: asNumber(row.eta_minutes),
    address: row.address,
    city: row.city,
    lat: asNumberOrNull(row.lat),
    lng: asNumberOrNull(row.lng),
    placed_at: asIso(row.placed_at),
    cancelled_at: row.cancelled_at ? asIso(row.cancelled_at) : null,
    map_proof: mapProof,
  };
}

function computedOrderStatus(row: OrderRow): OrderStatus {
  return statusFromPlacedAt(row.placed_at, Date.now(), row.status);
}

export async function viewOrder(user: UserProfile, orderId: string): Promise<OrderView> {
  const result = await query<OrderRow & { restaurant_name: string | null }>(
    `SELECT o.*, r.name AS restaurant_name
     FROM orders o
     LEFT JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.id = $1`,
    [orderId],
  );
  const row = result.rows[0];
  if (!row || row.user_id !== user.id) {
    throw new AppError(404, "Order not found.", "not_found");
  }
  const status = computedOrderStatus(row);
  const prep = await orderPrepMinutes(row.id);
  return {
    id: row.id,
    user_id: row.user_id,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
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
    map_proof: await orderMapProof(user, row, prep),
  };
}

export async function latestOrder(user: UserProfile): Promise<OrderView | null> {
  const result = await query<OrderRow & { restaurant_name: string | null }>(
    `SELECT o.*, r.name AS restaurant_name
     FROM orders o
     LEFT JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.user_id = $1
     ORDER BY o.placed_at DESC
     LIMIT 1`,
    [user.id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return viewOrder(user, row.id);
}

export async function listOrders(user: UserProfile): Promise<OrderView[]> {
  const result = await query<OrderRow & { restaurant_name: string | null }>(
    `SELECT o.*, r.name AS restaurant_name
     FROM orders o
     LEFT JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.user_id = $1
     ORDER BY o.placed_at DESC`,
    [user.id],
  );
  if (result.rows.length === 0) return [];

  const [itemRows, prepRows, restaurants] = await Promise.all([
    query<OrderItemRow>(
      `SELECT oi.*
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.user_id = $1
       ORDER BY oi.dish_id`,
      [user.id],
    ),
    query<{ order_id: string; prep_minutes: number | string | null }>(
      `SELECT oi.order_id, MAX(d.prep_minutes) AS prep_minutes
       FROM order_items oi
       JOIN dishes d ON d.id = oi.dish_id
       JOIN orders o ON o.id = oi.order_id
       WHERE o.user_id = $1
       GROUP BY oi.order_id`,
      [user.id],
    ),
    restaurantsByIds(result.rows.map((row) => row.restaurant_id)),
  ]);

  const itemsByOrder = new Map<string, ReturnType<typeof mapOrderItem>[]>();
  for (const row of itemRows.rows) {
    const orderId = row.order_id;
    if (!orderId) continue;
    const list = itemsByOrder.get(orderId) ?? [];
    list.push(mapOrderItem(row));
    itemsByOrder.set(orderId, list);
  }
  const prepByOrder = new Map(
    prepRows.rows.map((row) => [row.order_id, asNumber(row.prep_minutes ?? 0)]),
  );

  return Promise.all(
    result.rows.map(async (row) => {
      const prep = prepByOrder.get(row.id) ?? 0;
      const mapProof = await mapProofForOrder(
        user,
        row,
        restaurants.get(row.restaurant_id),
        prep,
      );
      return orderViewFromRow(user, row, itemsByOrder.get(row.id) ?? [], mapProof);
    }),
  );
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
