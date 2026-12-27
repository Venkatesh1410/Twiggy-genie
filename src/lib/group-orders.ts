import { randomBytes } from "node:crypto";
import { liveProfile, newId } from "./auth";
import {
  cartHash,
  confirmationTtlMs,
  HIGH_VALUE_LIMIT,
  profileHash,
} from "./checkout";
import { getDish, getRestaurant } from "./commerce";
import {
  asBoolean,
  asIso,
  asNumber,
  asStringArray,
  query,
  transaction,
} from "./db";
import { AppError } from "./errors";
import { etaMinutes, resolveUserPin, sameCity } from "./eta";
import { assertOrderable, assertWithinBudget, dishAllowed } from "./guardrails";
import { getMapProof } from "./map-proof";
import type { CartItemView, CartView, Dish, Restaurant, UserProfile, VegType } from "./types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type GroupItemView = CartItemView & {
  added_by: string;
  added_by_name: string | null;
  unsafe: boolean;
  unsafe_reason: string | null;
};

export type GroupOrderView = {
  id: string;
  code: string;
  share_path: string;
  host_user_id: string;
  host_name: string | null;
  is_host: boolean;
  status: string;
  expires_at: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: GroupItemView[];
  item_count: number;
  subtotal: number;
  total: number;
  eta_minutes: number | null;
  unsafe_count: number;
  placed_order_id: string | null;
};

type GroupRow = {
  id: string;
  code: string;
  host_user_id: string;
  restaurant_id: string | null;
  status: string;
  expires_at: Date | string;
  placed_order_id: string | null;
  host_name: string | null;
};

type GroupItemRow = {
  dish_id: string;
  quantity: number | string;
  added_by: string;
  added_by_name: string | null;
  name: string;
  veg_type: string;
  jain_friendly: boolean | string;
  spice_level: number | string;
  allergens: unknown;
  price: number | string;
  prep_minutes: number | string;
  restaurant_id: string;
};

export function groupTtlMs(): number {
  const hours = Number(process.env.GROUP_TTL_HOURS ?? 24);
  return (Number.isFinite(hours) && hours > 0 ? hours : 24) * 60 * 60 * 1000;
}

function newGroupCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

function normalizeCode(code: unknown): string {
  return String(code ?? "")
    .trim()
    .toUpperCase();
}

function groupCartHash(cart: CartView): string {
  return cartHash(cart);
}

async function loadGroupRow(code: string): Promise<GroupRow | null> {
  const result = await query<GroupRow>(
    `SELECT g.id, g.code, g.host_user_id, g.restaurant_id, g.status, g.expires_at, g.placed_order_id,
            u.name AS host_name
     FROM group_orders g
     JOIN users u ON u.id = g.host_user_id
     WHERE g.code = $1`,
    [code],
  );
  return result.rows[0] ?? null;
}

function assertLiveGroup(row: GroupRow | null): GroupRow {
  if (!row) {
    throw new AppError(404, "Group order was not found.", "not_found");
  }
  if (row.status !== "open" || new Date(row.expires_at).getTime() <= Date.now()) {
    throw new AppError(404, "This group link has expired or is closed.", "group_expired");
  }
  return row;
}

async function joinMember(groupId: string, userId: string): Promise<void> {
  await query(
    `INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [groupId, userId],
  );
}

async function hostProfile(hostUserId: string): Promise<UserProfile> {
  const result = await query<{
    id: string;
    email: string | null;
    name: string | null;
    address: string | null;
    city: string | null;
    lat: number | string | null;
    lng: number | string | null;
    diet: string;
    allergens: unknown;
    budget: number | string | null;
  }>(`SELECT * FROM users WHERE id = $1`, [hostUserId]);
  const row = result.rows[0];
  if (!row) throw new AppError(404, "Host was not found.", "not_found");
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: row.lat == null ? null : asNumber(row.lat),
    lng: row.lng == null ? null : asNumber(row.lng),
    diet: (row.diet as UserProfile["diet"]) ?? "nonveg",
    allergens: asStringArray(row.allergens),
    budget: row.budget == null ? null : asNumber(row.budget),
  };
}

async function loadGroupItems(groupId: string, host: UserProfile): Promise<GroupItemView[]> {
  const result = await query<GroupItemRow>(
    `SELECT
       gi.dish_id,
       gi.quantity,
       gi.added_by,
       u.name AS added_by_name,
       d.name,
       d.veg_type,
       d.jain_friendly,
       d.spice_level,
       d.allergens,
       d.price,
       d.prep_minutes,
       d.restaurant_id
     FROM group_items gi
     JOIN dishes d ON d.id = gi.dish_id
     JOIN users u ON u.id = gi.added_by
     WHERE gi.group_id = $1
     ORDER BY d.id`,
    [groupId],
  );
  return result.rows.map((row) => {
    const dish: Pick<Dish, "id" | "name" | "veg_type" | "jain_friendly" | "allergens"> = {
      id: row.dish_id,
      name: row.name,
      veg_type: row.veg_type as VegType,
      jain_friendly: asBoolean(row.jain_friendly),
      allergens: asStringArray(row.allergens),
    };
    const allowed = dishAllowed(host, dish);
    const quantity = asNumber(row.quantity);
    const unit = asNumber(row.price);
    return {
      dish_id: row.dish_id,
      name: row.name,
      quantity,
      unit_price: unit,
      line_total: unit * quantity,
      veg_type: row.veg_type as VegType,
      jain_friendly: asBoolean(row.jain_friendly),
      allergens: asStringArray(row.allergens),
      spice_level: asNumber(row.spice_level),
      prep_minutes: asNumber(row.prep_minutes),
      added_by: row.added_by,
      added_by_name: row.added_by_name,
      unsafe: !allowed.ok,
      unsafe_reason: allowed.ok ? null : allowed.reason,
    };
  });
}

async function toCartView(group: GroupRow, host: UserProfile, items: GroupItemView[]): Promise<CartView> {
  const restaurant = group.restaurant_id ? await getRestaurant(group.restaurant_id) : null;
  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const prep = items.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
  const pin = resolveUserPin(host);
  const eta = restaurant && items.length ? etaMinutes(restaurant, pin, prep) : null;
  const map_proof =
    restaurant && items.length
      ? await getMapProof({
          restaurantId: restaurant.id,
          restaurantPin: { lat: restaurant.lat, lng: restaurant.lng },
          userPin: pin,
          prepMinutes: prep,
          scoredEtaMinutes: eta,
        })
      : null;
  return {
    restaurant_id: group.restaurant_id,
    restaurant_name: restaurant?.name ?? null,
    items: items.map((item) => ({
      dish_id: item.dish_id,
      name: item.name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
      veg_type: item.veg_type,
      jain_friendly: item.jain_friendly,
      allergens: item.allergens,
      spice_level: item.spice_level,
      prep_minutes: item.prep_minutes,
    })),
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    total: subtotal,
    eta_minutes: eta,
    map_proof,
  };
}

async function viewGroup(row: GroupRow, viewer: UserProfile): Promise<GroupOrderView> {
  const host = await hostProfile(row.host_user_id);
  const items = await loadGroupItems(row.id, host);
  const cart = await toCartView(row, host, items);
  return {
    id: row.id,
    code: row.code,
    share_path: `/group/${row.code}`,
    host_user_id: row.host_user_id,
    host_name: row.host_name,
    is_host: viewer.id === row.host_user_id,
    status: row.status,
    expires_at: asIso(row.expires_at),
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name,
    items,
    item_count: cart.item_count,
    subtotal: cart.subtotal,
    total: cart.total,
    eta_minutes: cart.eta_minutes,
    unsafe_count: items.filter((item) => item.unsafe).length,
    placed_order_id: row.placed_order_id,
  };
}

async function invalidateGroupConfirmations(groupId: string): Promise<void> {
  await query(
    `UPDATE group_confirmations
     SET expires_at = NOW()
     WHERE group_id = $1 AND used_at IS NULL AND expires_at > NOW()`,
    [groupId],
  );
}

export async function createGroupOrder(host: UserProfile): Promise<GroupOrderView> {
  host = await liveProfile(host);
  const id = newId("grp");
  let code = newGroupCode();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const existing = await query(`SELECT id FROM group_orders WHERE code = $1`, [code]);
    if (!existing.rows[0]) break;
    code = newGroupCode();
  }
  const expires = new Date(Date.now() + groupTtlMs());
  await query(
    `INSERT INTO group_orders (id, code, host_user_id, status, expires_at)
     VALUES ($1,$2,$3,'open',$4)`,
    [id, code, host.id, expires.toISOString()],
  );
  await joinMember(id, host.id);
  const row = await loadGroupRow(code);
  if (!row) throw new AppError(500, "Failed to create group order.", "group_create_failed");
  return viewGroup(row, host);
}

export async function listOpenGroups(user: UserProfile): Promise<GroupOrderView[]> {
  user = await liveProfile(user);
  const result = await query<{ code: string }>(
    `SELECT DISTINCT g.code
     FROM group_orders g
     LEFT JOIN group_members m ON m.group_id = g.id
     WHERE (g.host_user_id = $1 OR m.user_id = $1)
       AND g.status = 'open'
       AND g.expires_at > NOW()
     ORDER BY g.code`,
    [user.id],
  );
  const groups: GroupOrderView[] = [];
  for (const row of result.rows) {
    const live = await loadGroupRow(row.code);
    if (!live) continue;
    groups.push(await viewGroup(live, user));
  }
  return groups;
}

export async function getGroupOrder(user: UserProfile, code: unknown): Promise<GroupOrderView> {
  user = await liveProfile(user);
  const normalized = normalizeCode(code);
  if (!normalized) throw new AppError(404, "Group order was not found.", "not_found");
  const row = assertLiveGroup(await loadGroupRow(normalized));
  await joinMember(row.id, user.id);
  return viewGroup(row, user);
}

async function loadDishAndRestaurant(dishId: string): Promise<{ dish: Dish; restaurant: Restaurant }> {
  const dish = await getDish(dishId);
  if (!dish) throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
  const restaurant = await getRestaurant(dish.restaurant_id);
  if (!restaurant) {
    throw new AppError(404, `Restaurant ${dish.restaurant_id} was not found.`, "not_found");
  }
  return { dish, restaurant };
}

export async function addGroupItem(
  user: UserProfile,
  code: unknown,
  input: { dish_id?: unknown; quantity?: unknown; price?: unknown },
): Promise<GroupOrderView> {
  user = await liveProfile(user);
  const row = assertLiveGroup(await loadGroupRow(normalizeCode(code)));
  await joinMember(row.id, user.id);

  const dishId = String(input.dish_id ?? "").trim();
  if (!dishId) throw new AppError(400, "dish_id is required.", "invalid_dish");
  const quantity = input.quantity == null ? 1 : Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError(400, "quantity must be a positive integer.", "invalid_quantity");
  }

  const { dish, restaurant } = await loadDishAndRestaurant(dishId);
  if (!restaurant.is_open) {
    throw new AppError(
      409,
      `Restaurant ${restaurant.id} (${restaurant.name}) is closed and cannot take orders.`,
      "restaurant_closed",
    );
  }

  const host = await hostProfile(row.host_user_id);
  if (host.city && !sameCity(host.city, restaurant.city)) {
    throw new AppError(
      409,
      `Restaurant ${restaurant.id} is not in the host city ${host.city}.`,
      "city_mismatch",
    );
  }
  if (row.restaurant_id && row.restaurant_id !== restaurant.id) {
    throw new AppError(
      409,
      `This group cart is already ordering from ${row.restaurant_id}.`,
      "restaurant_mismatch",
    );
  }

  const currentItems = await loadGroupItems(row.id, host);
  const existingQty = currentItems.find((item) => item.dish_id === dish.id)?.quantity ?? 0;
  const currentTotal = currentItems.reduce((sum, item) => sum + item.line_total, 0);
  const nextTotal = currentTotal - existingQty * dish.price + (existingQty + quantity) * dish.price;
  assertWithinBudget(host, nextTotal);

  await transaction(async (tx) => {
    await tx.query(
      `UPDATE group_orders SET restaurant_id = $2 WHERE id = $1 AND status = 'open'`,
      [row.id, restaurant.id],
    );
    await tx.query(
      `INSERT INTO group_items (group_id, dish_id, quantity, added_by)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (group_id, dish_id)
       DO UPDATE SET quantity = group_items.quantity + EXCLUDED.quantity`,
      [row.id, dish.id, quantity, user.id],
    );
  });
  await invalidateGroupConfirmations(row.id);
  const live = assertLiveGroup(await loadGroupRow(row.code));
  return viewGroup(live, user);
}

async function assertGroupOrderable(host: UserProfile, cart: CartView, items: GroupItemView[]) {
  if (!cart.items.length || !cart.restaurant_id) {
    throw new AppError(400, "Group cart is empty.", "empty_cart");
  }
  const restaurant = await getRestaurant(cart.restaurant_id);
  if (!restaurant) {
    throw new AppError(404, `Restaurant ${cart.restaurant_id} was not found.`, "not_found");
  }
  for (const item of items) {
    assertOrderable(
      host,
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

function requireHost(user: UserProfile, row: GroupRow): void {
  if (user.id !== row.host_user_id) {
    throw new AppError(403, "Only the host can preview or place this group order.", "host_only");
  }
}

export async function previewGroupOrder(
  user: UserProfile,
  code: unknown,
  input: { high_value_confirmed?: unknown } = {},
) {
  user = await liveProfile(user);
  const row = assertLiveGroup(await loadGroupRow(normalizeCode(code)));
  requireHost(user, row);
  const host = await hostProfile(row.host_user_id);
  const items = await loadGroupItems(row.id, host);
  const cart = await toCartView(row, host, items);
  const unsafe = items.filter((item) => item.unsafe);

  if (unsafe.length > 0) {
    return {
      confirmation_id: null,
      expires_at: null,
      group_code: row.code,
      restaurant_id: cart.restaurant_id,
      restaurant_name: cart.restaurant_name,
      items,
      subtotal: cart.subtotal,
      total: cart.total,
      eta_minutes: cart.eta_minutes,
      map_proof: cart.map_proof,
      address: host.address,
      city: host.city,
      requires_high_value_confirmation: false,
      high_value_confirmed: false,
      can_place: false,
      unsafe_items: unsafe,
      message: "Some dishes are unsafe for the host. Remove them before Yes.",
    };
  }

  const restaurant = await assertGroupOrderable(host, cart, items);
  assertWithinBudget(host, cart.total);
  const highValue = cart.total > HIGH_VALUE_LIMIT;
  const highValueConfirmed = input.high_value_confirmed === true;
  if (highValue && !highValueConfirmed) {
    return {
      confirmation_id: null,
      expires_at: null,
      group_code: row.code,
      restaurant_id: cart.restaurant_id,
      restaurant_name: cart.restaurant_name,
      items,
      subtotal: cart.subtotal,
      total: cart.total,
      eta_minutes: cart.eta_minutes,
      map_proof: cart.map_proof,
      address: host.address,
      city: host.city,
      requires_high_value_confirmation: true,
      high_value_confirmed: false,
      can_place: false,
      unsafe_items: [],
      message:
        "Order total exceeds 2000. Preview again with high_value_confirmed true to receive a confirmation_id.",
    };
  }

  const id = newId("gcf");
  const expires = new Date(Date.now() + confirmationTtlMs());
  await query(
    `INSERT INTO group_confirmations (
       id, group_id, user_id, cart_hash, profile_hash, total, high_value_confirmed, expires_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      row.id,
      host.id,
      groupCartHash(cart),
      profileHash(host),
      cart.total,
      highValue ? highValueConfirmed : false,
      expires.toISOString(),
    ],
  );

  const prep = cart.items.reduce((max, item) => Math.max(max, item.prep_minutes), 0);
  return {
    confirmation_id: id,
    expires_at: expires.toISOString(),
    group_code: row.code,
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name,
    items,
    subtotal: cart.subtotal,
    total: cart.total,
    eta_minutes: etaMinutes(restaurant, resolveUserPin(host), prep),
    map_proof: cart.map_proof,
    address: host.address,
    city: host.city,
    requires_high_value_confirmation: highValue,
    high_value_confirmed: highValue ? highValueConfirmed : false,
    can_place: true,
    unsafe_items: [],
    message: "Preview ready. Place the order with this confirmation_id.",
  };
}

export async function placeGroupOrder(
  user: UserProfile,
  code: unknown,
  input: { confirmation_id?: unknown; high_value_confirmed?: unknown },
) {
  user = await liveProfile(user);
  const row = assertLiveGroup(await loadGroupRow(normalizeCode(code)));
  requireHost(user, row);

  const confirmationId = String(input.confirmation_id ?? "").trim();
  if (!confirmationId) {
    throw new AppError(400, "confirmation_id is required.", "missing_confirmation");
  }

  const existing = await query<{
    user_id: string;
    group_id: string;
    used_at: Date | string | null;
    expires_at: Date | string;
  }>(`SELECT user_id, group_id, used_at, expires_at FROM group_confirmations WHERE id = $1`, [
    confirmationId,
  ]);
  const previewed = existing.rows[0];
  if (!previewed || previewed.user_id !== user.id || previewed.group_id !== row.id) {
    throw new AppError(404, "confirmation_id is invalid.", "invalid_confirmation");
  }
  if (previewed.used_at) {
    throw new AppError(409, "confirmation_id has already been used.", "confirmation_used");
  }
  if (new Date(previewed.expires_at).getTime() <= Date.now()) {
    throw new AppError(409, "confirmation_id has expired or was invalidated.", "confirmation_expired");
  }

  const host = await hostProfile(row.host_user_id);
  const items = await loadGroupItems(row.id, host);
  const cart = await toCartView(row, host, items);
  const restaurant = await assertGroupOrderable(host, cart, items);
  assertWithinBudget(host, cart.total);

  return transaction(async (tx) => {
    const locked = await tx.query<{
      id: string;
      user_id: string;
      group_id: string;
      cart_hash: string;
      profile_hash: string;
      total: number | string;
      high_value_confirmed: boolean;
      expires_at: Date | string;
      used_at: Date | string | null;
    }>(`SELECT * FROM group_confirmations WHERE id = $1 FOR UPDATE`, [confirmationId]);
    const confirmation = locked.rows[0];
    if (!confirmation || confirmation.user_id !== user.id || confirmation.group_id !== row.id) {
      throw new AppError(404, "confirmation_id is invalid.", "invalid_confirmation");
    }
    if (confirmation.used_at) {
      throw new AppError(409, "confirmation_id has already been used.", "confirmation_used");
    }
    if (new Date(confirmation.expires_at).getTime() <= Date.now()) {
      throw new AppError(409, "confirmation_id has expired or was invalidated.", "confirmation_expired");
    }
    if (confirmation.cart_hash !== groupCartHash(cart) || confirmation.profile_hash !== profileHash(host)) {
      throw new AppError(
        409,
        "Group cart, address, diet, or allergens changed after preview. Request a new confirmation_id.",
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
    const eta = etaMinutes(restaurant, resolveUserPin(host), prep) ?? prep + 8;

    const marked = await tx.query<{ id: string }>(
      `UPDATE group_confirmations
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
        host.id,
        restaurant.id,
        cart.total,
        eta,
        host.address,
        host.city,
        host.lat,
        host.lng,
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

    await tx.query(`DELETE FROM group_items WHERE group_id = $1`, [row.id]);
    await tx.query(
      `UPDATE group_orders
       SET status = 'placed', placed_order_id = $2, restaurant_id = NULL
       WHERE id = $1`,
      [row.id, orderId],
    );

    return {
      order: {
        id: orderId,
        user_id: host.id,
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
        address: host.address,
        city: host.city,
        lat: host.lat,
        lng: host.lng,
        placed_at: new Date().toISOString(),
        cancelled_at: null,
        group_code: row.code,
        map_proof: await getMapProof({
          restaurantId: restaurant.id,
          restaurantPin: { lat: restaurant.lat, lng: restaurant.lng },
          userPin: resolveUserPin(host),
          prepMinutes: prep,
          scoredEtaMinutes: eta,
        }),
      },
    };
  });
}
