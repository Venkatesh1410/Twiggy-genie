import { getDish, getRestaurant } from "./commerce";
import { query } from "./db";
import { dishAllowed } from "./guardrails";
import type { UserProfile } from "./types";

export type PreferenceItem = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
};

export type PreferenceBasket = {
  restaurant_id: string;
  restaurant_name: string;
  items: PreferenceItem[];
  total: number;
  times_ordered: number;
  orderable: boolean;
  blocked_reason: string | null;
};

export type PreferenceMemory = {
  usual: PreferenceBasket | null;
  last_order: PreferenceBasket | null;
  order_count: number;
};

type OrderHead = {
  id: string;
  restaurant_id: string;
  restaurant_name: string | null;
  status: string;
  total: number | string;
};

type OrderLine = {
  order_id: string;
  dish_id: string;
  name: string;
  quantity: number | string;
  unit_price: number | string;
};

function signature(items: PreferenceItem[]): string {
  return items
    .map((item) => `${item.dish_id}:${item.quantity}`)
    .sort()
    .join("|");
}

async function revalidateBasket(
  user: UserProfile,
  basket: Omit<PreferenceBasket, "orderable" | "blocked_reason" | "total"> & { total?: number },
): Promise<PreferenceBasket> {
  const restaurant = await getRestaurant(basket.restaurant_id);
  if (!restaurant) {
    return {
      ...basket,
      total: basket.total ?? 0,
      orderable: false,
      blocked_reason: `${basket.restaurant_name} is no longer in the catalogue.`,
    };
  }
  if (!restaurant.is_open) {
    return {
      ...basket,
      restaurant_name: restaurant.name,
      total: basket.total ?? 0,
      orderable: false,
      blocked_reason: `${restaurant.name} is closed and cannot take orders.`,
    };
  }

  const liveItems: PreferenceItem[] = [];
  for (const item of basket.items) {
    const dish = await getDish(item.dish_id);
    if (!dish || dish.restaurant_id !== restaurant.id) {
      return {
        ...basket,
        restaurant_name: restaurant.name,
        total: basket.total ?? 0,
        orderable: false,
        blocked_reason: `${item.name} is no longer on that menu.`,
      };
    }
    const allowed = dishAllowed(user, dish);
    if (!allowed.ok) {
      return {
        ...basket,
        restaurant_name: restaurant.name,
        total: basket.total ?? 0,
        orderable: false,
        blocked_reason: allowed.reason,
      };
    }
    liveItems.push({
      dish_id: dish.id,
      name: dish.name,
      quantity: item.quantity,
      unit_price: dish.price,
    });
  }

  const total = liveItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  if (user.budget != null && total > user.budget) {
    return {
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      items: liveItems,
      total,
      times_ordered: basket.times_ordered,
      orderable: false,
      blocked_reason: `That basket is now ₹${total}, over the saved budget of ₹${user.budget}.`,
    };
  }

  return {
    restaurant_id: restaurant.id,
    restaurant_name: restaurant.name,
    items: liveItems,
    total,
    times_ordered: basket.times_ordered,
    orderable: true,
    blocked_reason: null,
  };
}

export async function loadPreferenceMemory(user: UserProfile): Promise<PreferenceMemory> {
  const orders = await query<OrderHead>(
    `SELECT o.id, o.restaurant_id, r.name AS restaurant_name, o.status, o.total
     FROM orders o
     LEFT JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.user_id = $1 AND o.status <> 'CANCELLED'
     ORDER BY o.placed_at DESC`,
    [user.id],
  );
  if (orders.rows.length === 0) {
    return { usual: null, last_order: null, order_count: 0 };
  }

  const lines = await query<OrderLine>(
    `SELECT oi.order_id, oi.dish_id, oi.name, oi.quantity, oi.unit_price
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = $1 AND o.status <> 'CANCELLED'
     ORDER BY oi.dish_id`,
    [user.id],
  );
  const itemsByOrder = new Map<string, PreferenceItem[]>();
  for (const line of lines.rows) {
    const list = itemsByOrder.get(line.order_id) ?? [];
    list.push({
      dish_id: line.dish_id,
      name: line.name,
      quantity: Number(line.quantity),
      unit_price: Number(line.unit_price),
    });
    itemsByOrder.set(line.order_id, list);
  }

  const counts = new Map<string, { count: number; head: OrderHead; items: PreferenceItem[] }>();
  for (const head of orders.rows) {
    const items = itemsByOrder.get(head.id) ?? [];
    if (items.length === 0) continue;
    const key = `${head.restaurant_id}|${signature(items)}`;
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { count: 1, head, items });
  }

  let usualSource: { count: number; head: OrderHead; items: PreferenceItem[] } | null = null;
  for (const entry of counts.values()) {
    if (entry.count < 2) continue;
    if (!usualSource || entry.count > usualSource.count) usualSource = entry;
  }

  const lastHead = orders.rows[0];
  const lastItems = lastHead ? (itemsByOrder.get(lastHead.id) ?? []) : [];
  const lastOrder =
    lastHead && lastItems.length
      ? await revalidateBasket(user, {
          restaurant_id: lastHead.restaurant_id,
          restaurant_name: lastHead.restaurant_name ?? lastHead.restaurant_id,
          items: lastItems,
          times_ordered: 1,
          total: Number(lastHead.total),
        })
      : null;

  const usual = usualSource
    ? await revalidateBasket(user, {
        restaurant_id: usualSource.head.restaurant_id,
        restaurant_name: usualSource.head.restaurant_name ?? usualSource.head.restaurant_id,
        items: usualSource.items,
        times_ordered: usualSource.count,
      })
    : null;

  return { usual, last_order: lastOrder, order_count: orders.rows.length };
}

export function basketLine(basket: PreferenceBasket): string {
  return basket.items.map((item) => `${item.quantity}× ${item.name}`).join(", ");
}

export function isUsualRequest(text: string): boolean {
  return /\b(my usual|the usual|your usual|same as last time|order again|repeat (?:my |the )?last order)\b/i.test(
    text,
  );
}

export function wantsLastOrder(text: string): boolean {
  return /\b(same as last time|order again|repeat (?:my |the )?last order)\b/i.test(text);
}
