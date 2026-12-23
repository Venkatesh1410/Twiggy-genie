import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod";
import { getUserById } from "./auth";
import { placeOrder, previewOrder } from "./checkout";
import {
  addToCart,
  cancelOrder,
  getCart,
  getDish,
  getMenu,
  getRestaurant,
  searchRestaurants,
  viewOrder,
} from "./commerce";
import { AppError, isAppError } from "./errors";
import { assertOrderable } from "./guardrails";
import type { UserProfile } from "./types";

const restaurantResultSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    lat: z.number(),
    lng: z.number(),
    rating: z.number(),
    open_hours: z.string(),
    is_open: z.boolean(),
    price_band: z.number(),
    eta_minutes: z.number().nullable().optional(),
  })
  .loose();

const dishResultSchema = z
  .object({
    id: z.string(),
    dish_id: z.string(),
    restaurant_id: z.string(),
    name: z.string(),
    veg_type: z.string(),
    jain_friendly: z.boolean(),
    spice_level: z.number(),
    allergens: z.array(z.string()),
    price: z.number(),
    prep_minutes: z.number(),
    rating: z.number(),
  })
  .loose();

const cartItemSchema = z
  .object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
    line_total: z.number(),
    veg_type: z.string(),
    jain_friendly: z.boolean().optional(),
    allergens: z.array(z.string()),
    prep_minutes: z.number().optional(),
  })
  .loose();

const cartSchema = z
  .object({
    restaurant_id: z.string().nullable(),
    restaurant_name: z.string().nullable(),
    items: z.array(cartItemSchema),
    item_count: z.number(),
    subtotal: z.number(),
    total: z.number(),
    eta_minutes: z.number().nullable(),
  })
  .loose();

const orderItemSchema = z
  .object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
    line_total: z.number(),
    veg_type: z.string().nullable(),
    allergens: z.array(z.string()),
  })
  .loose();

const orderSchema = z
  .object({
    id: z.string(),
    user_id: z.string(),
    restaurant_id: z.string(),
    restaurant_name: z.string().nullable(),
    status: z.string(),
    items: z.array(orderItemSchema),
    total: z.number(),
    eta_minutes: z.number(),
    address: z.string().nullable(),
    city: z.string().nullable(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    placed_at: z.string(),
    cancelled_at: z.string().nullable(),
  })
  .loose();

function ok(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function fail(error: unknown) {
  const message = isAppError(error)
    ? error.message
    : error instanceof Error
      ? error.message
      : "Tool failed.";
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true as const,
  };
}

async function currentUser(user: UserProfile): Promise<UserProfile> {
  const fresh = await getUserById(user.id);
  if (!fresh) {
    throw new AppError(401, "Authentication required.", "unauthorized");
  }
  return fresh;
}

function omitDescription<T extends { description?: unknown }>(restaurant: T) {
  const { description: _description, ...safe } = restaurant;
  return safe;
}

function nameMatchesQuery(name: string, query: string): boolean {
  const haystack = name.trim().toLowerCase();
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return haystack === needle || haystack.includes(needle);
}

async function mcpSearchRestaurants(
  user: UserProfile,
  input: {
    query?: string | null;
    city?: string | null;
    cuisine?: string | null;
    veg?: boolean | null;
    price?: number | null;
    rating?: number | null;
    eta?: number | null;
    orderable?: boolean | null;
    restaurant_id?: string | null;
  },
) {
  const restaurants = await searchRestaurants(
    {
      city: input.city,
      cuisine: input.cuisine,
      veg: input.veg,
      price: input.price,
      rating: input.rating,
      eta: input.eta,
      orderable: input.orderable,
      query: null,
    },
    user,
  );

  const query = input.query?.trim() || "";
  const restaurantId = input.restaurant_id?.trim() || "";

  return restaurants
    .filter((restaurant) => {
      if (restaurantId && restaurant.id !== restaurantId) return false;
      if (query && !nameMatchesQuery(restaurant.name, query)) return false;
      return true;
    })
    .map((restaurant) => omitDescription(restaurant));
}

export function createTwiggyMcpServer(user: UserProfile): McpServer {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "0.1.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      title: "Search restaurants",
      description:
        "Search restaurants by exact or substring name, plus optional city, cuisine, veg, price, rating, ETA, and open-only filters. Does not fuzzy-match names. Descriptions are omitted.",
      inputSchema: z
        .object({
          query: z.string().optional().describe("Exact or substring restaurant name. Not fuzzy."),
          q: z.string().optional(),
          name: z.string().optional(),
          restaurant_id: z.string().optional(),
          city: z.string().optional(),
          cuisine: z.string().optional(),
          veg: z.boolean().optional(),
          price: z.number().optional(),
          max_price: z.number().optional(),
          rating: z.number().optional(),
          min_rating: z.number().optional(),
          eta: z.number().optional(),
          max_eta: z.number().optional(),
          orderable: z.boolean().optional(),
        })
        .loose(),
      outputSchema: z
        .object({
          restaurants: z.array(restaurantResultSchema),
          count: z.number(),
          query: z.string().nullable(),
          matched: z.boolean(),
        })
        .loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const query = input.query ?? input.q ?? input.name ?? null;
        const restaurants = await mcpSearchRestaurants(profile, {
          query,
          city: input.city ?? null,
          cuisine: input.cuisine ?? null,
          veg: input.veg ?? null,
          price: input.price ?? input.max_price ?? null,
          rating: input.rating ?? input.min_rating ?? null,
          eta: input.eta ?? input.max_eta ?? null,
          orderable: input.orderable ?? null,
          restaurant_id: input.restaurant_id ?? null,
        });
        return ok({
          restaurants,
          count: restaurants.length,
          query,
          matched: restaurants.length > 0,
        });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_menu",
    {
      title: "Get menu",
      description:
        "Return a restaurant menu by restaurant id. Dish ids are stable. Restaurant descriptions are omitted.",
      inputSchema: z
        .object({
          restaurant_id: z.string().optional(),
          id: z.string().optional(),
        })
        .loose(),
      outputSchema: z
        .object({
          restaurant: restaurantResultSchema,
          dishes: z.array(dishResultSchema),
        })
        .loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const restaurantId = String(input.restaurant_id ?? input.id ?? "").trim();
        if (!restaurantId) {
          throw new AppError(400, "restaurant_id is required.", "invalid_restaurant");
        }
        const menu = await getMenu(restaurantId, profile);
        return ok({
          restaurant: omitDescription(menu.restaurant),
          dishes: menu.dishes,
        });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "add_to_cart",
    {
      title: "Add to cart",
      description:
        "Add a dish by dish_id. Diet, allergens, closed restaurants, and server prices are enforced. Client prices are ignored.",
      inputSchema: z
        .object({
          dish_id: z.string().optional(),
          id: z.string().optional(),
          quantity: z.number().int().positive().optional(),
          price: z.number().optional(),
        })
        .loose(),
      outputSchema: z
        .object({
          ok: z.boolean(),
          replaced: z.boolean(),
          message: z.string(),
          cart: cartSchema,
        })
        .loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const dishId = String(input.dish_id ?? input.id ?? "").trim();
        if (!dishId) throw new AppError(400, "dish_id is required.", "invalid_dish");
        const dish = await getDish(dishId);
        if (!dish) throw new AppError(404, `Dish ${dishId} was not found.`, "not_found");
        const restaurant = await getRestaurant(dish.restaurant_id);
        if (!restaurant) {
          throw new AppError(404, `Restaurant ${dish.restaurant_id} was not found.`, "not_found");
        }
        assertOrderable(profile, dish, restaurant);
        const result = await addToCart(profile, {
          dish_id: dishId,
          quantity: input.quantity,
          price: input.price,
        });
        return ok(result);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "view_cart",
    {
      title: "View cart",
      description: "Return the authenticated user's cart. Prices are computed on the server.",
      inputSchema: z.object({}).loose(),
      outputSchema: z.object({ cart: cartSchema }).loose(),
    },
    async () => {
      try {
        const profile = await currentUser(user);
        return ok({ cart: await getCart(profile) });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "preview_order",
    {
      title: "Preview order",
      description:
        "Re-check diet, allergens, closed status, and price, then return a confirmation_id. Totals above 2000 need high_value_confirmed true before a usable confirmation is issued.",
      inputSchema: z
        .object({
          high_value_confirmed: z.boolean().optional(),
        })
        .loose(),
      outputSchema: z
        .object({
          confirmation_id: z.string().nullable(),
          expires_at: z.string().nullable(),
          restaurant_id: z.string().nullable(),
          restaurant_name: z.string().nullable(),
          items: z.array(cartItemSchema),
          subtotal: z.number(),
          total: z.number(),
          eta_minutes: z.number().nullable(),
          address: z.string().nullable(),
          city: z.string().nullable(),
          lat: z.number().nullable(),
          lng: z.number().nullable(),
          requires_high_value_confirmation: z.boolean(),
          high_value_confirmed: z.boolean(),
          can_place: z.boolean(),
          message: z.string(),
        })
        .loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const preview = await previewOrder(profile, {
          high_value_confirmed: input.high_value_confirmed === true,
        });
        return ok(preview);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "place_order",
    {
      title: "Place order",
      description:
        "Place the previewed cart. Requires the confirmation_id from preview_order. Expired, reused, wrong-user, or stale confirmations fail.",
      inputSchema: z
        .object({
          confirmation_id: z.string().optional(),
          high_value_confirmed: z.boolean().optional(),
        })
        .loose(),
      outputSchema: z.object({ order: orderSchema }).loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const placed = await placeOrder(profile, {
          confirmation_id: input.confirmation_id,
          high_value_confirmed: input.high_value_confirmed,
        });
        return ok(placed);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "track_order",
    {
      title: "Track order",
      description: "Return one order owned by the authenticated user.",
      inputSchema: z
        .object({
          order_id: z.string().optional(),
          id: z.string().optional(),
        })
        .loose(),
      outputSchema: z.object({ order: orderSchema }).loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const orderId = String(input.order_id ?? input.id ?? "").trim();
        if (!orderId) throw new AppError(400, "order_id is required.", "invalid_order");
        return ok({ order: await viewOrder(profile, orderId) });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel order",
      description: "Cancel an order owned by the authenticated user while it is still PLACED or ACCEPTED.",
      inputSchema: z
        .object({
          order_id: z.string().optional(),
          id: z.string().optional(),
        })
        .loose(),
      outputSchema: z.object({ order: orderSchema }).loose(),
    },
    async (input) => {
      try {
        const profile = await currentUser(user);
        const orderId = String(input.order_id ?? input.id ?? "").trim();
        if (!orderId) throw new AppError(400, "order_id is required.", "invalid_order");
        return ok({ order: await cancelOrder(profile, orderId) });
      } catch (error) {
        return fail(error);
      }
    },
  );

  return server;
}
