import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { getCart, getDish, removeFromCart, updateCartItem } from "./commerce";
import { AppError } from "./errors";
import { dishSafeForUser } from "./genie-policy";
import { createTwiggyMcpServer } from "./mcp-server";
import type { CartView, UserProfile } from "./types";

export const MODEL_TOOL_NAMES = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "track_order",
  "cancel_order",
] as const;

export type ModelToolName = (typeof MODEL_TOOL_NAMES)[number];

export type ToolInvokeResult = {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  isError: boolean;
  data: Record<string, unknown>;
  text: string;
  summary: string;
  cart?: CartView;
};

type McpToolResult = {
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
  content?: Array<{ type: string; text?: string }>;
};

function toolText(result: McpToolResult): string {
  return (result.content ?? [])
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();
}

function structured(result: McpToolResult): Record<string, unknown> {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent;
  }
  const text = toolText(result);
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return { message: text };
  }
  return { message: text };
}

function summarize(name: string, data: Record<string, unknown>, text: string, isError: boolean): string {
  if (isError) return text || `${name} failed.`;
  if (name === "search_restaurants") {
    const count = Number(data.count ?? 0);
    const query = data.query ? ` for "${String(data.query)}"` : "";
    return `${count} restaurant${count === 1 ? "" : "s"}${query}.`;
  }
  if (name === "get_menu") {
    const dishes = Array.isArray(data.dishes) ? data.dishes.length : 0;
    const restaurant = data.restaurant as { name?: string; id?: string } | undefined;
    return `${restaurant?.name ?? restaurant?.id ?? "menu"}: ${dishes} dishes.`;
  }
  if (name === "add_to_cart" || name === "view_cart" || name === "update_cart" || name === "remove_from_cart") {
    const cart = (data.cart ?? data) as { item_count?: number; total?: number; restaurant_name?: string };
    return `Cart ${cart.item_count ?? 0} item(s), total ₹${cart.total ?? 0}${
      cart.restaurant_name ? ` from ${cart.restaurant_name}` : ""
    }.`;
  }
  if (name === "preview_order") {
    if (data.requires_high_value_confirmation && !data.confirmation_id) {
      return `Preview total ₹${data.total}. High-value confirmation required.`;
    }
    return `Preview total ₹${data.total}, scored ETA ${data.eta_minutes ?? "?"} min.`;
  }
  if (name === "place_order") {
    const order = data.order as { id?: string; status?: string; total?: number } | undefined;
    return order ? `Order ${order.id} ${order.status}, total ₹${order.total}.` : text;
  }
  return text || `${name} completed.`;
}

function stripDescriptions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripDescriptions);
  if (!value || typeof value !== "object") return value;
  const rec = value as Record<string, unknown>;
  const next: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(rec)) {
    if (key === "description") continue;
    next[key] = stripDescriptions(nested);
  }
  return next;
}

export class GenieMcpSession {
  readonly user: UserProfile;
  private client: Client | null = null;
  private server: ReturnType<typeof createTwiggyMcpServer> | null = null;

  constructor(user: UserProfile) {
    this.user = user;
  }

  async open(): Promise<void> {
    if (this.client) return;
    this.server = createTwiggyMcpServer(this.user);
    this.client = new Client({ name: "twiggy-genie", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([this.server.connect(serverTransport), this.client.connect(clientTransport)]);
  }

  async close(): Promise<void> {
    await this.client?.close();
    await this.server?.close();
    this.client = null;
    this.server = null;
  }

  async call(
    name: string,
    args: Record<string, unknown> = {},
    options: { allowPlaceOrder?: boolean; allowHighValueConfirm?: boolean } = {},
  ): Promise<ToolInvokeResult> {
    if (name === "place_order" && !options.allowPlaceOrder) {
      throw new AppError(403, "The model cannot place an order.", "place_order_blocked");
    }
    if (name === "preview_order" && !options.allowHighValueConfirm) {
      const safeArgs = { ...args };
      delete safeArgs.high_value_confirmed;
      args = safeArgs;
    }
    if (name !== "place_order" && !MODEL_TOOL_NAMES.includes(name as ModelToolName) && name !== "update_cart" && name !== "remove_from_cart") {
      throw new AppError(400, `Unknown tool ${name}.`, "unknown_tool");
    }

    if (name === "update_cart") {
      const result = await updateCartItem(this.user, {
        dish_id: args.dish_id,
        quantity: args.quantity,
      });
      const data = stripDescriptions(result) as Record<string, unknown>;
      return {
        name,
        args,
        ok: true,
        isError: false,
        data,
        text: JSON.stringify(data),
        summary: summarize(name, data, "", false),
        cart: result.cart,
      };
    }

    if (name === "remove_from_cart") {
      const dishId = args.dish_id == null ? null : String(args.dish_id);
      const result = await removeFromCart(this.user, dishId);
      const data = stripDescriptions(result) as Record<string, unknown>;
      return {
        name,
        args,
        ok: true,
        isError: false,
        data,
        text: JSON.stringify(data),
        summary: summarize(name, data, "", false),
        cart: result.cart,
      };
    }

    if (name === "add_to_cart") {
      const dishId = String(args.dish_id ?? args.id ?? "").trim();
      const dish = dishId ? await getDish(dishId) : null;
      if (dish && !dishSafeForUser(this.user, dish)) {
        const text = `Dish ${dish.id} (${dish.name}) is not safe for the saved diet or allergens.`;
        return {
          name,
          args,
          ok: false,
          isError: true,
          data: { message: text },
          text,
          summary: text,
        };
      }
    }

    await this.open();
    if (!this.client) throw new AppError(500, "MCP session is not open.", "mcp_session");

    const result = (await this.client.callTool({
      name,
      arguments: args,
    })) as McpToolResult;
    const text = toolText(result);
    const data = stripDescriptions(structured(result)) as Record<string, unknown>;
    const isError = result.isError === true;
    const cart =
      data.cart && typeof data.cart === "object"
        ? (data.cart as CartView)
        : name === "view_cart"
          ? ((data.cart as CartView | undefined) ?? undefined)
          : undefined;

    let liveCart = cart;
    if (!liveCart && (name === "add_to_cart" || name === "preview_order" || name === "place_order")) {
      liveCart = await getCart(this.user);
    }

    return {
      name,
      args,
      ok: !isError,
      isError,
      data,
      text: text || JSON.stringify(data),
      summary: summarize(name, data, text, isError),
      cart: liveCart,
    };
  }
}

export function modelToolDefinitions() {
  return [
    {
      type: "function" as const,
      function: {
        name: "search_restaurants",
        description:
          "Search restaurants by exact or substring name plus city, cuisine, veg, price, rating, ETA. Does not fuzzy-match. Descriptions are omitted. Catalogue facts come from this tool, never from guesses.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string" },
            city: { type: "string" },
            cuisine: { type: "string" },
            veg: { type: "boolean" },
            price: { type: "number" },
            eta: { type: "number" },
            orderable: { type: "boolean" },
            restaurant_id: { type: "string" },
          },
        },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "get_menu",
        description: "Return a restaurant menu by restaurant_id. Descriptions are omitted. Dish facts come from this menu.",
        parameters: {
          type: "object",
          properties: { restaurant_id: { type: "string" } },
          required: ["restaurant_id"],
        },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "add_to_cart",
        description: "Add a dish by dish_id. Diet, allergens, closed restaurants, and server prices are enforced.",
        parameters: {
          type: "object",
          properties: {
            dish_id: { type: "string" },
            quantity: { type: "integer" },
          },
          required: ["dish_id"],
        },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "view_cart",
        description: "Return the authenticated user's cart.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "preview_order",
        description:
          "Preview the cart. Totals above 2000 do not receive a confirmation id until the diner confirms the high-value total.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "track_order",
        description: "Return one order owned by the authenticated user.",
        parameters: {
          type: "object",
          properties: { order_id: { type: "string" } },
          required: ["order_id"],
        },
      },
    },
    {
      type: "function" as const,
      function: {
        name: "cancel_order",
        description: "Cancel an order owned by the authenticated user while it is still PLACED or ACCEPTED.",
        parameters: {
          type: "object",
          properties: { order_id: { type: "string" } },
          required: ["order_id"],
        },
      },
    },
  ];
}
