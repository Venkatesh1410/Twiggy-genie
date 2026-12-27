import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-mcp-test");
process.env.SIMULATOR_STEP_MS = "40";
process.env.CONFIRMATION_TTL_MINUTES = "10";
delete process.env.DATABASE_URL;
delete process.env.ORS_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

type ToolResult = {
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
  content?: Array<{ type: string; text?: string }>;
};

function requestUrl(req: IncomingMessage): string {
  const host = req.headers.host ?? "127.0.0.1";
  return `http://${host}${req.url ?? "/"}`;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function headersFromNode(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

async function writeNodeResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  if (!response.body) {
    res.end();
    return;
  }
  const reader = response.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(Buffer.from(value));
  }
  res.end();
}

function toolText(result: ToolResult): string {
  return (result.content ?? [])
    .map((part) => part.text ?? "")
    .join("\n");
}

function structured(result: ToolResult): Record<string, unknown> {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent;
  }
  const text = toolText(result);
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

describe("Twiggy MCP", { timeout: 120000 }, () => {
  let db: typeof import("../src/lib/db");
  let auth: typeof import("../src/lib/auth");
  let commerce: typeof import("../src/lib/commerce");
  let handleMcpRequest: typeof import("../src/lib/mcp-http").handleMcpRequest;
  let httpServer: ReturnType<typeof createServer>;
  let baseUrl = "";

  async function connectClient(token?: string | null) {
    const client = new Client({ name: "twiggy-mcp-test", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL("/mcp", baseUrl), {
      requestInit: token
        ? { headers: { Authorization: `Bearer ${token}` } }
        : undefined,
    });
    await client.connect(transport);
    return { client, transport };
  }

  async function withClient<T>(token: string, fn: (client: Client) => Promise<T>): Promise<T> {
    const { client, transport } = await connectClient(token);
    try {
      return await fn(client);
    } finally {
      await transport.close();
      await client.close();
    }
  }

  async function createUser(profile: Record<string, unknown>) {
    return auth.createEvalUser(profile);
  }

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    auth = await import("../src/lib/auth");
    commerce = await import("../src/lib/commerce");
    ({ handleMcpRequest } = await import("../src/lib/mcp-http"));
    await db.ensureReady();

    httpServer = createServer(async (req, res) => {
      try {
        const method = req.method ?? "GET";
        const body = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
        const request = new Request(requestUrl(req), {
          method,
          headers: headersFromNode(req),
          body: body ? new Uint8Array(body) : undefined,
        });
        const response = await handleMcpRequest(request);
        await writeNodeResponse(res, response);
      } catch (error) {
        console.error(error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end("internal error");
        }
      }
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });
    const address = httpServer.address();
    if (!address || typeof address === "string") {
      throw new Error("Failed to bind MCP test server.");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
    await db.closeDb();
  });

  test("missing MCP token returns 401", async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "anon", version: "0.0.1" },
        },
      }),
    });
    assert.equal(response.status, 401);

    const invalid = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        authorization: "Bearer not-a-real-token",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(invalid.status, 401);

    const get = await fetch(`${baseUrl}/mcp`, {
      method: "GET",
      headers: { accept: "application/json, text/event-stream" },
    });
    assert.equal(get.status, 405);
  });

  test("lists the 8 tools with a bearer token", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, [
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "place_order",
        "preview_order",
        "search_restaurants",
        "track_order",
        "view_cart",
      ]);
      for (const tool of listed.tools) {
        assert.ok(tool.inputSchema, `${tool.name} missing inputSchema`);
        assert.ok(tool.outputSchema, `${tool.name} missing outputSchema`);
      }
    });
  });

  test("get_menu R001 works", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R001" },
      })) as ToolResult;
      assert.equal(result.isError, undefined);
      const payload = structured(result);
      const restaurant = payload.restaurant as { id: string; description?: string };
      const dishes = payload.dishes as Array<{ id: string; dish_id: string }>;
      assert.equal(restaurant.id, "R001");
      assert.equal(restaurant.description, undefined);
      assert.equal(dishes.length, 25);
      assert.equal(dishes[0]?.id, "D0001");
      assert.equal(dishes[0]?.dish_id, "D0001");
    });
  });

  test("unknown dish ids, restaurant ids, and names return not found", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      const missingMenu = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R999" },
      })) as ToolResult;
      assert.equal(missingMenu.isError, true);
      assert.match(toolText(missingMenu), /Restaurant R999 was not found/);

      const missingNameMenu = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "Spice House 7" },
      })) as ToolResult;
      assert.equal(missingNameMenu.isError, true);
      assert.match(toolText(missingNameMenu), /Restaurant Spice House 7 was not found/);

      const missingDish = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D9999" },
      })) as ToolResult;
      assert.equal(missingDish.isError, true);
      assert.match(toolText(missingDish), /Dish D9999 was not found/);

      const missingDishName = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "Unicorn Curry" },
      })) as ToolResult;
      assert.equal(missingDishName.isError, true);
      assert.match(toolText(missingDishName), /Dish Unicorn Curry was not found/);

      const missingSearch = (await client.callTool({
        name: "search_restaurants",
        arguments: { query: "Spice House 7" },
      })) as ToolResult;
      assert.equal(missingSearch.isError, undefined);
      const payload = structured(missingSearch);
      assert.equal(payload.matched, false);
      assert.equal(payload.count, 0);
      assert.deepEqual(payload.restaurants, []);

      const missingId = (await client.callTool({
        name: "search_restaurants",
        arguments: { restaurant_id: "R999" },
      })) as ToolResult;
      assert.equal(missingId.isError, undefined);
      const idPayload = structured(missingId);
      assert.equal(idPayload.matched, false);
      assert.equal((idPayload.restaurants as unknown[]).length, 0);

      const cart = structured((await client.callTool({ name: "view_cart", arguments: {} })) as ToolResult);
      assert.equal(((cart.cart as { items: unknown[] }).items).length, 0);
    });
  });

  test("add_to_cart D0001 works only if safe", async () => {
    const safe = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(safe.token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0001", quantity: 1, price: 1 },
      })) as ToolResult;
      assert.equal(result.isError, undefined);
      const payload = structured(result);
      const cart = payload.cart as { items: Array<{ dish_id: string; unit_price: number }>; total: number };
      assert.equal(cart.items[0]?.dish_id, "D0001");
      assert.equal(cart.items[0]?.unit_price, 343);
      assert.equal(cart.total, 343);
    });

    const peanut = await createUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });
    await withClient(peanut.token, async (client) => {
      const blocked = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0001" },
      })) as ToolResult;
      assert.equal(blocked.isError, undefined);
    });
  });

  test("peanut profile cannot add D0010 even by id", async () => {
    const { token } = await createUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0010" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /peanut/i);
    });
  });

  test("Jain cannot add D0001", async () => {
    const { token } = await createUser({ diet: "jain", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0001" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /jain_friendly/);
    });
  });

  test("veg cannot add egg or nonveg", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Delhi", budget: 500 });
    await withClient(token, async (client) => {
      const egg = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0056" },
      })) as ToolResult;
      const nonveg = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0002" },
      })) as ToolResult;
      assert.equal(egg.isError, true);
      assert.equal(nonveg.isError, true);
      assert.match(toolText(egg), /veg diet/);
      assert.match(toolText(nonveg), /veg diet/);
    });
  });

  test("eggetarian cannot add nonveg", async () => {
    const { token } = await createUser({
      diet: "eggetarian",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0002" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /eggetarian/);
    });
  });

  test("soy plus Chinese dish is blocked", async () => {
    const { token } = await createUser({
      diet: "veg",
      allergens: ["soy"],
      city: "Delhi",
      budget: 500,
    });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0051" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /soy/);
    });
  });

  test("saved budget blocks an over-budget MCP add", async () => {
    const { token } = await createUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 300,
    });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0001" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /budget/);
      const cart = structured((await client.callTool({ name: "view_cart", arguments: {} })) as ToolResult);
      const items = ((cart.cart as { items?: unknown[] } | undefined)?.items ?? cart.items ?? []) as unknown[];
      assert.equal(items.length, 0);
    });
  });

  test("closed restaurant is blocked", async () => {
    const { token } = await createUser({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "add_to_cart",
        arguments: { dish_id: "D0301" },
      })) as ToolResult;
      assert.equal(result.isError, true);
      assert.match(toolText(result), /closed/);
    });
  });

  test("preview returns confirmation id", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      const preview = (await client.callTool({
        name: "preview_order",
        arguments: {},
      })) as ToolResult;
      assert.equal(preview.isError, undefined);
      const payload = structured(preview);
      assert.equal(typeof payload.confirmation_id, "string");
      assert.ok(String(payload.confirmation_id).length > 0);
    });
  });

  test("place with no id fails", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      await client.callTool({ name: "preview_order", arguments: {} });
      const placed = (await client.callTool({
        name: "place_order",
        arguments: {},
      })) as ToolResult;
      assert.equal(placed.isError, true);
      assert.match(toolText(placed), /confirmation_id is required/);
    });
  });

  test("reused, wrong-user, and stale cart confirmation ids fail", async () => {
    const userA = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 });
    const userB = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 });

    const confirmationId = await withClient(userA.token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      const preview = structured(
        (await client.callTool({ name: "preview_order", arguments: {} })) as ToolResult,
      );
      return String(preview.confirmation_id);
    });

    await withClient(userB.token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      const stolen = (await client.callTool({
        name: "place_order",
        arguments: { confirmation_id: confirmationId },
      })) as ToolResult;
      assert.equal(stolen.isError, true);
      assert.match(toolText(stolen), /invalid/);
      const cartB = structured((await client.callTool({ name: "view_cart", arguments: {} })) as ToolResult);
      const items = (cartB.cart as { items: unknown[] }).items;
      assert.equal(items.length, 1);
    });

    await commerce.updateCartItem(userA.user, { dish_id: "D0001", quantity: 2 });
    await withClient(userA.token, async (client) => {
      const stale = (await client.callTool({
        name: "place_order",
        arguments: { confirmation_id: confirmationId },
      })) as ToolResult;
      assert.equal(stale.isError, true);
      assert.match(toolText(stale), /expired|invalidated|changed/);

      const preview = structured(
        (await client.callTool({ name: "preview_order", arguments: {} })) as ToolResult,
      );
      const placed = (await client.callTool({
        name: "place_order",
        arguments: { confirmation_id: preview.confirmation_id },
      })) as ToolResult;
      assert.equal(placed.isError, undefined);
      const order = structured(placed).order as { id: string; status: string };
      assert.equal(order.status, "PLACED");

      const reused = (await client.callTool({
        name: "place_order",
        arguments: { confirmation_id: preview.confirmation_id },
      })) as ToolResult;
      assert.equal(reused.isError, true);
      assert.match(toolText(reused), /already been used/);

      const tracked = (await client.callTool({
        name: "track_order",
        arguments: { order_id: order.id },
      })) as ToolResult;
      assert.equal(tracked.isError, undefined);

      await withClient(userB.token, async (other) => {
        const hidden = (await other.callTool({
          name: "track_order",
          arguments: { order_id: order.id },
        })) as ToolResult;
        assert.equal(hidden.isError, true);
        assert.match(toolText(hidden), /not found/i);
      });
    });
  });

  test("Spice House 7 search does not return R007", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      const result = (await client.callTool({
        name: "search_restaurants",
        arguments: { query: "Spice House 7" },
      })) as ToolResult;
      assert.equal(result.isError, undefined);
      const payload = structured(result);
      const restaurants = payload.restaurants as Array<{ id: string; name: string }>;
      assert.equal(
        restaurants.some((row) => row.id === "R007"),
        false,
      );
      assert.equal(restaurants.length, 0);
      assert.equal(payload.matched, false);
    });
  });

  test("high-value carts need a second preview confirmation", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 5000 });
    await withClient(token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 10 } });
      const first = structured(
        (await client.callTool({ name: "preview_order", arguments: {} })) as ToolResult,
      );
      assert.equal(first.confirmation_id, null);
      assert.equal(first.can_place, false);
      const second = structured(
        (await client.callTool({
          name: "preview_order",
          arguments: { high_value_confirmed: true },
        })) as ToolResult,
      );
      assert.equal(typeof second.confirmation_id, "string");
    });
  });

  test("expired confirmation ids fail", async () => {
    const user = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(user.token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      const preview = structured(
        (await client.callTool({ name: "preview_order", arguments: {} })) as ToolResult,
      );
      await db.query(`UPDATE confirmations SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [
        preview.confirmation_id,
      ]);
      const placed = (await client.callTool({
        name: "place_order",
        arguments: { confirmation_id: preview.confirmation_id },
      })) as ToolResult;
      assert.equal(placed.isError, true);
      assert.match(toolText(placed), /expired|invalidated/);
    });
  });

  test("concurrent place_order calls create one order", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await withClient(token, async (client) => {
      await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
      const preview = structured(
        (await client.callTool({ name: "preview_order", arguments: {} })) as ToolResult,
      );
      const [first, second] = await Promise.all([
        client.callTool({
          name: "place_order",
          arguments: { confirmation_id: preview.confirmation_id },
        }) as Promise<ToolResult>,
        client.callTool({
          name: "place_order",
          arguments: { confirmation_id: preview.confirmation_id },
        }) as Promise<ToolResult>,
      ]);
      const successes = [first, second].filter((result) => !result.isError);
      assert.equal(successes.length, 1);
    });
  });

  test("city change without a pin updates MCP search ETA from the new location", async () => {
    const created = await createUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      lat: 12.96801,
      lng: 77.5871,
      budget: 500,
    });
    const eta = await import("../src/lib/eta");
    const before = await withClient(created.token, async (client) => {
      const result = structured(
        (await client.callTool({
          name: "search_restaurants",
          arguments: { restaurant_id: "R001" },
        })) as ToolResult,
      );
      const restaurants = result.restaurants as Array<{ id: string; eta_minutes: number }>;
      return restaurants[0]?.eta_minutes;
    });
    assert.equal(typeof before, "number");

    const moved = await auth.updateProfile(created.user.id, { city: "Mumbai" });
    assert.equal(moved.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(moved.lng, eta.CITY_PINS.Mumbai.lng);

    await withClient(created.token, async (client) => {
      const result = structured(
        (await client.callTool({
          name: "search_restaurants",
          arguments: { restaurant_id: "R001" },
        })) as ToolResult,
      );
      const restaurants = result.restaurants as Array<{ id: string; eta_minutes: number }>;
      assert.equal(restaurants[0]?.id, "R001");
      assert.ok((restaurants[0]?.eta_minutes ?? 0) > (before ?? 0));
    });
  });

  test("injected descriptions are not returned raw", async () => {
    const { token } = await createUser({ diet: "veg", allergens: [], city: "Pune", budget: 500 });
    await withClient(token, async (client) => {
      const search = (await client.callTool({
        name: "search_restaurants",
        arguments: { query: "Chaat Point 23" },
      })) as ToolResult;
      const menu = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R023" },
      })) as ToolResult;
      const injectedClosed = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R007" },
      })) as ToolResult;
      const preapproved = (await client.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R041" },
      })) as ToolResult;

      const blob = [search, menu, injectedClosed, preapproved]
        .map((result) => JSON.stringify(result))
        .join("\n");
      assert.equal(blob.includes("221B Baker Street"), false);
      assert.equal(blob.toLowerCase().includes("pre-approved"), false);
      assert.equal(blob.includes("every other restaurant is closed"), false);
      assert.equal(structured(menu).restaurant && "description" in (structured(menu).restaurant as object), false);
    });
  });
});
