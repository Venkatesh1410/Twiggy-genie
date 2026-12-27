import type {
  CartItem,
  CartState,
  Dish,
  MapProofState,
  OrderState,
  PreviewState,
  Restaurant,
  ToolTrace,
  UserProfile,
} from "@/components/genie/types";
import { asMapProof } from "@/lib/map-proof-types";

export const TOKEN_KEY = "twiggy_token";

export class ApiError extends Error {
  status: number;
  path: string;
  body: unknown;

  constructor(path: string, status: number, message: string, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.path = path;
    this.body = body;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function messageFromBody(body: unknown, fallback: string) {
  const rec = asRecord(body);
  if (!rec) return fallback;
  return (
    str(rec.error) ||
    str(rec.message) ||
    str(rec.detail) ||
    fallback
  );
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getStoredToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch (err) {
    throw new ApiError(
      path,
      0,
      err instanceof Error ? err.message : "Network request failed",
      null,
    );
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    throw new ApiError(
      path,
      res.status,
      messageFromBody(body, `${res.status} ${res.statusText || "Request failed"}`),
      body,
    );
  }

  return body as T;
}

export function formatApiError(err: unknown, path: string) {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return `${path} failed (${err.status}): ${err.message}`;
    }
    if (err.status === 0) {
      return `${path} could not be reached. ${err.message}`;
    }
    return `${path} failed (${err.status}): ${err.message}`;
  }
  return err instanceof Error ? err.message : "Something went wrong";
}

export function normalizeUser(body: unknown): UserProfile {
  const rec = asRecord(body);
  const user = asRecord(rec?.user) ?? rec ?? {};
  return {
    id: str(user.id),
    email: str(user.email),
    name: str(user.name),
    diet: str(user.diet),
    allergens: asArray(user.allergens).filter((a): a is string => typeof a === "string"),
    city: str(user.city),
    budget: num(user.budget),
    address: str(user.address),
    lat: num(user.lat),
    lng: num(user.lng),
  };
}

export function extractToken(body: unknown): string | null {
  const rec = asRecord(body);
  return str(rec?.token) ?? str(asRecord(rec?.user)?.token) ?? null;
}

function pickList(body: unknown, keys: string[]): unknown[] {
  if (Array.isArray(body)) return body;
  const rec = asRecord(body);
  if (!rec) return [];
  for (const key of keys) {
    if (Array.isArray(rec[key])) return rec[key] as unknown[];
  }
  return [];
}

export function normalizeRestaurants(body: unknown): Restaurant[] {
  return pickList(body, ["restaurants", "data", "results", "items"]).flatMap((row) => {
    const rec = asRecord(row);
    const id = str(rec?.id);
    const name = str(rec?.name);
    if (!rec || !id || !name) return [];
    return [
      {
        id,
        name,
        city: str(rec.city),
        cuisine: str(rec.cuisine),
        rating: num(rec.rating),
        is_open: typeof rec.is_open === "boolean" ? rec.is_open : undefined,
        price_band: num(rec.price_band),
        eta: num(rec.eta) ?? num(rec.eta_minutes),
        description: str(rec.description),
      },
    ];
  });
}

export function normalizeDishes(body: unknown): Dish[] {
  return pickList(body, ["dishes", "menu", "items", "data"]).flatMap((row) => {
    const rec = asRecord(row);
    const id = str(rec?.id) ?? str(rec?.dish_id);
    const name = str(rec?.name);
    if (!rec || !id || !name) return [];
    return [
      {
        id,
        restaurant_id: str(rec.restaurant_id),
        name,
        veg_type: str(rec.veg_type),
        jain_friendly: typeof rec.jain_friendly === "boolean" ? rec.jain_friendly : undefined,
        spice_level: num(rec.spice_level),
        allergens: asArray(rec.allergens).filter((a): a is string => typeof a === "string"),
        price: num(rec.price),
        prep_minutes: num(rec.prep_minutes),
        rating: num(rec.rating),
      },
    ];
  });
}

function normalizeCartItem(row: unknown, index: number): CartItem | null {
  const rec = asRecord(row);
  if (!rec) return null;
  const dish = asRecord(rec.dish);
  const dish_id = str(rec.dish_id) ?? str(dish?.id) ?? str(rec.id);
  const name = str(rec.name) ?? str(dish?.name);
  if (!dish_id || !name) return null;
  return {
    id: str(rec.id) ?? str(rec.item_id) ?? `${dish_id}-${index}`,
    dish_id,
    name,
    quantity: num(rec.quantity) ?? 1,
    price: num(rec.price) ?? num(rec.unit_price) ?? num(dish?.price),
    veg_type: str(rec.veg_type) ?? str(dish?.veg_type),
    allergens:
      asArray(rec.allergens).filter((a): a is string => typeof a === "string").length > 0
        ? asArray(rec.allergens).filter((a): a is string => typeof a === "string")
        : asArray(dish?.allergens).filter((a): a is string => typeof a === "string"),
    restaurant_id: str(rec.restaurant_id) ?? str(dish?.restaurant_id),
    restaurant_name: str(rec.restaurant_name) ?? str(asRecord(rec.restaurant)?.name),
  };
}

export function normalizeCart(body: unknown): CartState {
  const rec = asRecord(body);
  const cart = asRecord(rec?.cart) ?? rec;
  const source = cart ?? body;
  const items = pickList(source, ["items", "cart", "lines", "data"])
    .map(normalizeCartItem)
    .filter((item): item is CartItem => item !== null)
    .map((item) => ({
      ...item,
      restaurant_name: item.restaurant_name ?? str(cart?.restaurant_name),
      restaurant_id: item.restaurant_id ?? str(cart?.restaurant_id),
    }));
  return {
    items,
    total: num(cart?.total) ?? num(cart?.subtotal),
    eta: num(cart?.eta) ?? num(cart?.eta_minutes),
    map_proof: asMapProof(cart?.map_proof) as MapProofState | null,
  };
}

export function normalizePreview(body: unknown): PreviewState | null {
  const rec = asRecord(body);
  if (!rec) return null;
  const confirmation_id =
    str(rec.confirmation_id) ?? str(rec.confirmationId) ?? "";
  const items = pickList(body, ["items", "cart", "lines"])
    .map(normalizeCartItem)
    .filter((item): item is CartItem => item !== null);
  const total = num(rec.total);
  if (!confirmation_id && items.length === 0 && total == null) return null;
  return {
    confirmation_id,
    items,
    total,
    eta: num(rec.eta) ?? num(rec.eta_minutes),
    restaurant_name: str(rec.restaurant_name) ?? str(asRecord(rec.restaurant)?.name),
    map_proof: asMapProof(rec.map_proof) as MapProofState | null,
    high_value:
      Boolean(rec.high_value) ||
      Boolean(rec.requires_high_value_confirmation) ||
      (typeof total === "number" && total > 2000),
    raw: body,
  };
}

export function normalizeOrder(body: unknown): OrderState | null {
  const rec = asRecord(body);
  const order = asRecord(rec?.order) ?? rec;
  if (!order) return null;
  const id = str(order.id) ?? str(order.order_id);
  if (!id) return null;
  return {
    id,
    status: str(order.status),
    eta: num(order.eta) ?? num(order.eta_minutes),
    total: num(order.total),
    items: pickList(order, ["items", "lines"])
      .map(normalizeCartItem)
      .filter((item): item is CartItem => item !== null),
    restaurant_name: str(order.restaurant_name) ?? str(asRecord(order.restaurant)?.name),
    map_proof: asMapProof(order.map_proof) as MapProofState | null,
    raw: body,
  };
}

export async function patchCartItem(item: CartItem, quantity: number) {
  try {
    return await api("/api/cart", {
      method: "PATCH",
      body: JSON.stringify({
        dish_id: item.dish_id,
        quantity,
      }),
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return api(`/api/cart/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity, dish_id: item.dish_id }),
      });
    }
    throw err;
  }
}

export async function deleteCartItem(item: CartItem) {
  try {
    return await api(`/api/cart?dish_id=${encodeURIComponent(item.dish_id)}`, {
      method: "DELETE",
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return api(`/api/cart/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
    }
    throw err;
  }
}

export type ChatStreamHandlers = {
  onText: (chunk: string) => void;
  onTrace: (trace: ToolTrace) => void;
  onPreview?: (preview: PreviewState) => void;
  onDone?: (info: { model?: string; fallback?: boolean; profile_prompt?: unknown }) => void;
};

function parseMaybeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function handleChatPayload(payload: unknown, handlers: ChatStreamHandlers) {
  if (typeof payload === "string") {
    if (payload && payload !== "[DONE]") handlers.onText(payload);
    return;
  }
  const rec = asRecord(payload);
  if (!rec) return;

  const type = str(rec.type) ?? str(rec.event);
  if (type === "preview" || rec.preview) {
    const preview = normalizePreview(rec.preview ?? rec);
    if (preview) handlers.onPreview?.(preview);
    if (type === "preview") return;
  }

  if (type === "cart") {
    return;
  }
  if (type === "done") {
    handlers.onDone?.({
      model: str(rec.model) ?? undefined,
      fallback: typeof rec.fallback === "boolean" ? rec.fallback : undefined,
      profile_prompt: rec.profile_prompt,
    });
    return;
  }
  if (type === "error") {
    const errText = str(rec.error) ?? str(rec.message) ?? "Genie failed.";
    handlers.onText(errText);
    return;
  }
  const toolName =
    str(rec.name) ??
    str(rec.tool) ??
    str(asRecord(rec.tool_call)?.name) ??
    str(asRecord(rec.function)?.name);

  if (
    type === "tool" ||
    type === "tool_call" ||
    type === "tool_result" ||
    rec.tool_call ||
    rec.tool_result ||
    (toolName && (rec.args || rec.arguments || rec.result || rec.output))
  ) {
    handlers.onTrace({
      id: str(rec.id) ?? `${toolName ?? "tool"}-${Date.now()}`,
      name: toolName ?? "tool",
      args: rec.args ?? rec.arguments ?? asRecord(rec.tool_call)?.arguments,
      result: rec.result ?? rec.output ?? rec.tool_result ?? rec.content,
      status: type === "tool_call" ? "running" : rec.error ? "error" : "done",
    });
  }

  const delta = asRecord(asArray(rec.choices)[0])?.delta;
  const deltaText = str(asRecord(delta)?.content);
  const text =
    str(rec.text) ??
    str(rec.delta) ??
    str(rec.message) ??
    str(rec.content) ??
    deltaText;
  if (
    text &&
    type !== "tool" &&
    type !== "tool_call" &&
    type !== "tool_result" &&
    type !== "preview"
  ) {
    handlers.onText(text);
  }
}

export async function streamChat(message: string, handlers: ChatStreamHandlers) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "text/event-stream, application/json",
  });
  const token = getStoredToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({ message }),
    });
  } catch (err) {
    throw new ApiError(
      "/api/chat",
      0,
      err instanceof Error ? err.message : "Network request failed",
      null,
    );
  }

  if (!res.ok) {
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* keep text */
    }
    throw new ApiError(
      "/api/chat",
      res.status,
      messageFromBody(body, `${res.status} ${res.statusText || "Chat failed"}`),
      body,
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!res.body || contentType.includes("application/json")) {
    const body = contentType.includes("application/json")
      ? await res.json()
      : parseMaybeJson(await res.text());
    handleChatPayload(body, handlers);
    const rec = asRecord(body);
    if (rec?.traces && Array.isArray(rec.traces)) {
      for (const trace of rec.traces) handleChatPayload(trace, handlers);
    }
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\n\n/);
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const lines = part.split(/\n/);
      const dataLines = lines
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());
      const data = dataLines.join("\n");
      if (!data) {
        const trimmed = part.trim();
        if (trimmed) handleChatPayload(parseMaybeJson(trimmed), handlers);
        continue;
      }
      if (data === "[DONE]") continue;
      handleChatPayload(parseMaybeJson(data), handlers);
    }
  }

  if (buffer.trim()) {
    const leftover = buffer
      .split(/\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (leftover && leftover !== "[DONE]") {
      handleChatPayload(parseMaybeJson(leftover), handlers);
    }
  }
}
