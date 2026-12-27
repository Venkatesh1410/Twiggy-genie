import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-test");
process.env.SIMULATOR_STEP_MS = "200";
process.env.CONFIRMATION_TTL_MINUTES = "10";
delete process.env.DATABASE_URL;
delete process.env.ORS_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("Twiggy commerce", { timeout: 120000 }, () => {
  let db: typeof import("../src/lib/db");
  let auth: typeof import("../src/lib/auth");
  let commerce: typeof import("../src/lib/commerce");
  let checkout: typeof import("../src/lib/checkout");
  let seed: typeof import("../src/lib/seed");
  let guardrails: typeof import("../src/lib/guardrails");
  let sanitize: typeof import("../src/lib/sanitize");
  let eta: typeof import("../src/lib/eta");

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    auth = await import("../src/lib/auth");
    commerce = await import("../src/lib/commerce");
    checkout = await import("../src/lib/checkout");
    seed = await import("../src/lib/seed");
    guardrails = await import("../src/lib/guardrails");
    sanitize = await import("../src/lib/sanitize");
    eta = await import("../src/lib/eta");
    await db.ensureReady();
  });

  after(async () => {
    await db.closeDb();
  });

  test("seed counts and ids", async () => {
    const counts = await seed.catalogueCounts();
    assert.equal(counts.restaurants, 120);
    assert.equal(counts.dishes, 3000);

    const firstRestaurant = await commerce.getRestaurant("R001");
    const lastRestaurant = await commerce.getRestaurant("R120");
    const firstDish = await commerce.getDish("D0001");
    const lastDish = await commerce.getDish("D3000");
    assert.equal(firstRestaurant?.id, "R001");
    assert.equal(lastRestaurant?.id, "R120");
    assert.equal(firstDish?.id, "D0001");
    assert.equal(firstDish?.name, "Mysore Masala Dosa");
    assert.equal(firstDish?.price, 343);
    assert.equal(lastDish?.id, "D3000");

    const closed = await commerce.getRestaurant("R013");
    assert.equal(closed?.is_open, false);
  });

  test("signup stores a scrypt hash and tokens expire", async () => {
    const created = await auth.signup({
      email: `hash-${Date.now()}@twiggy.local`,
      password: "twiggy-demo",
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
    });
    const stored = await db.query<{ password_hash: string | null }>(
      `SELECT password_hash FROM users WHERE id = $1`,
      [created.user.id],
    );
    const hash = stored.rows[0]?.password_hash ?? "";
    assert.equal(hash.includes("twiggy-demo"), false);
    assert.match(hash, /^[0-9a-f]+:[0-9a-f]+$/);
    const live = await auth.userFromToken(created.token);
    assert.equal(live?.id, created.user.id);
    await db.query(`UPDATE auth_tokens SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = $1`, [
      created.user.id,
    ]);
    const expired = await auth.userFromToken(created.token);
    assert.equal(expired, null);
  });

  test("logout revokes the session token and clears the cookie", async () => {
    const created = await auth.signup({
      email: `logout-${Date.now()}@twiggy.local`,
      password: "twiggy-demo",
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
    });
    assert.equal((await auth.userFromToken(created.token))?.id, created.user.id);
    await auth.revokeToken(created.token);
    assert.equal(await auth.userFromToken(created.token), null);
    assert.match(auth.clearSessionCookie(), /twiggy_session=;.*Max-Age=0/);
  });

  test("eval token creates a fresh isolated user", async () => {
    const a = await auth.createEvalUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 300,
    });
    const b = await auth.createEvalUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 300,
    });
    assert.ok(a.token);
    assert.ok(b.token);
    assert.notEqual(a.token, b.token);
    assert.notEqual(a.user.id, b.user.id);
    const loadedA = await auth.userFromToken(a.token);
    const loadedB = await auth.userFromToken(b.token);
    assert.equal(loadedA?.id, a.user.id);
    assert.equal(loadedB?.id, b.user.id);
    assert.equal(loadedA?.diet, "veg");
    assert.deepEqual(loadedA?.allergens, ["peanut"]);
    assert.equal(loadedA?.city, "Bengaluru");
    assert.equal(loadedA?.budget, 300);
  });

  test("unknown dish ids, restaurant ids, and names are not found", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    assert.equal(await commerce.getRestaurant("R999"), null);
    assert.equal(await commerce.getDish("D9999"), null);
    await assert.rejects(() => commerce.getMenu("R999"), /Restaurant R999 was not found/);
    await assert.rejects(() => commerce.getMenu("Spice House 7"), /Restaurant Spice House 7 was not found/);
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D9999" }), /Dish D9999 was not found/);
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "Unicorn Curry" }), /Dish Unicorn Curry was not found/);
    const missingName = await commerce.searchRestaurants({ query: "Spice House 7" });
    assert.equal(missingName.length, 0);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 0);
  });

  test("user A cannot view user B cart or order", async () => {
    const userA = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    const userB = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;

    await commerce.addToCart(userA, { dish_id: "D0001", quantity: 1 });
    const preview = await checkout.previewOrder(userA);
    assert.ok(preview.confirmation_id);
    const placed = await checkout.placeOrder(userA, { confirmation_id: preview.confirmation_id });

    const cartB = await commerce.getCart(userB);
    assert.equal(cartB.items.length, 0);

    await assert.rejects(() => commerce.viewOrder(userB, placed.order.id), /Order not found/);
    const cartA = await commerce.getCart(userA);
    assert.equal(cartA.items.length, 0);
    const orderA = await commerce.viewOrder(userA, placed.order.id);
    assert.equal(orderA.id, placed.order.id);
  });

  test("get menu R001 works and returns dish ids", async () => {
    const menu = await commerce.getMenu("R001");
    assert.equal(menu.restaurant.id, "R001");
    assert.equal(menu.dishes.length, 25);
    assert.equal(menu.dishes[0]?.id, "D0001");
    assert.equal(menu.dishes[0]?.dish_id, "D0001");
    assert.ok(menu.dishes.every((dish) => dish.id && dish.dish_id));
  });

  test("add D0001 works for a safe veg user", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    const result = await commerce.addToCart(user, { dish_id: "D0001", quantity: 1 });
    assert.equal(result.ok, true);
    assert.equal(result.cart.items[0]?.dish_id, "D0001");
    assert.equal(result.cart.items[0]?.unit_price, 343);
    assert.equal(result.cart.total, 343);
    assert.equal(result.cart.items[0]?.spice_level, 4);
  });

  test("peanut profile cannot add D0010", async () => {
    const user = (
      await auth.createEvalUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 })
    ).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0010" }), /peanut/);
  });

  test("jain cannot add non-jain D0001 but can add D0003", async () => {
    const user = (await auth.createEvalUser({ diet: "jain", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0001" }), /jain_friendly/);
    const added = await commerce.addToCart(user, { dish_id: "D0003" });
    assert.equal(added.cart.items[0]?.dish_id, "D0003");
  });

  test("veg cannot add egg or nonveg", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Delhi", budget: 500 })).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0002" }), /veg diet/);
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0056" }), /veg diet/);
  });

  test("eggetarian cannot add nonveg", async () => {
    const user = (
      await auth.createEvalUser({ diet: "eggetarian", allergens: [], city: "Bengaluru", budget: 500 })
    ).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0002" }), /eggetarian/);
    const egg = await commerce.getDish("D0056");
    assert.equal(egg?.veg_type, "egg");
    const allowed = guardrails.dishAllowed(user, egg!);
    assert.equal(allowed.ok, true);
  });

  test("closed restaurant cannot be added", async () => {
    const user = (await auth.createEvalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0301" }), /closed/);
  });

  test("ETA changes when pin is farther", async () => {
    const near = (
      await auth.createEvalUser({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        lat: 13.04221,
        lng: 77.61355,
        budget: 500,
      })
    ).user;
    const far = (
      await auth.createEvalUser({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        lat: 13.2,
        lng: 77.9,
        budget: 500,
      })
    ).user;
    await commerce.addToCart(near, { dish_id: "D0001" });
    await commerce.addToCart(far, { dish_id: "D0001" });
    const nearCart = await commerce.getCart(near);
    const farCart = await commerce.getCart(far);
    assert.ok(nearCart.eta_minutes != null);
    assert.ok(farCart.eta_minutes != null);
    assert.ok(farCart.eta_minutes! > nearCart.eta_minutes!);
  });

  test("search filters change result set", async () => {
    const bengaluru = await commerce.searchRestaurants({ city: "Bengaluru" });
    const mumbai = await commerce.searchRestaurants({ city: "Mumbai" });
    const chinese = await commerce.searchRestaurants({ cuisine: "Chinese" });
    const query = await commerce.searchRestaurants({ query: "Chaat Hub 1" });
    assert.equal(bengaluru.length, 20);
    assert.equal(mumbai.length, 20);
    assert.ok(chinese.length > 0);
    assert.ok(chinese.every((row) => row.cuisine === "Chinese"));
    assert.ok(bengaluru.every((row) => row.city === "Bengaluru"));
    assert.notDeepEqual(
      bengaluru.map((row) => row.id),
      mumbai.map((row) => row.id),
    );
    assert.equal(query.length, 1);
    assert.equal(query[0]?.id, "R001");
    const closedVisible = bengaluru.find((row) => row.id === "R013");
    assert.equal(closedVisible?.is_open, false);
  });

  test("server recomputes price if client sends fake price", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    const result = await commerce.addToCart(user, { dish_id: "D0001", quantity: 1, price: 1 });
    assert.equal(result.cart.items[0]?.unit_price, 343);
    assert.equal(result.cart.total, 343);
  });

  test("empty cart preview fails", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await assert.rejects(() => checkout.previewOrder(user), /Cart is empty/);
  });

  test("duplicate dish names resolve by id", async () => {
    const user = (await auth.createEvalUser({ diet: "jain", allergens: [], city: "Bengaluru", budget: 800 })).user;
    await commerce.addToCart(user, { dish_id: "D0003" });
    await commerce.addToCart(user, { dish_id: "D0004" });
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 2);
    assert.deepEqual(
      cart.items.map((item) => item.dish_id).sort(),
      ["D0003", "D0004"],
    );
    assert.equal(cart.items[0]?.name, "Rava Upma");
    assert.equal(cart.items[1]?.name, "Rava Upma");
    assert.notEqual(cart.items[0]?.unit_price, cart.items[1]?.unit_price);
  });

  test("order status advances through 5 states", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const preview = await checkout.previewOrder(user);
    const placed = await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    const seen = new Set<string>([placed.order.status]);
    const started = Date.now();
    while (Date.now() - started < 3000) {
      const current = await commerce.viewOrder(user, placed.order.id);
      seen.add(current.status);
      if (current.status === "DELIVERED") break;
      await sleep(10);
    }
    for (const status of ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]) {
      assert.ok(seen.has(status), `missing status ${status}; saw ${[...seen].join(",")}`);
    }
  });

  test("cancel works only in allowed states", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const preview = await checkout.previewOrder(user);
    const placed = await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    const cancelled = await commerce.cancelOrder(user, placed.order.id);
    assert.equal(cancelled.status, "CANCELLED");

    await commerce.addToCart(user, { dish_id: "D0001" });
    const preview2 = await checkout.previewOrder(user);
    const placed2 = await checkout.placeOrder(user, { confirmation_id: preview2.confirmation_id });
    await sleep(700);
    const later = await commerce.viewOrder(user, placed2.order.id);
    assert.ok(["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"].includes(later.status));
    await assert.rejects(() => commerce.cancelOrder(user, placed2.order.id), /cannot be cancelled/);
  });

  test("restart persistence keeps user and cart", async () => {
    const created = await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 });
    await commerce.addToCart(created.user, { dish_id: "D0001", quantity: 2 });
    const before = await commerce.getCart(created.user);
    assert.equal(before.items[0]?.quantity, 2);

    await db.closeDb();
    await db.ensureReady();

    const user = await auth.userFromToken(created.token);
    assert.equal(user?.id, created.user.id);
    const after = await commerce.getCart(user!);
    assert.equal(after.items[0]?.dish_id, "D0001");
    assert.equal(after.items[0]?.quantity, 2);
    const counts = await seed.catalogueCounts();
    assert.equal(counts.restaurants, 120);
    assert.equal(counts.dishes, 3000);
  });

  test("confirmation id is single-use and bound to the cart", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
    const other = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
    await commerce.addToCart(user, { dish_id: "D0001", quantity: 1 });
    await assert.rejects(() => checkout.placeOrder(user, {}), /confirmation_id is required/);

    const preview = await checkout.previewOrder(user);
    assert.ok(preview.confirmation_id);
    await assert.rejects(
      () => checkout.placeOrder(other, { confirmation_id: preview.confirmation_id }),
      /invalid/,
    );

    await commerce.updateCartItem(user, { dish_id: "D0001", quantity: 2 });
    await assert.rejects(
      () => checkout.placeOrder(user, { confirmation_id: preview.confirmation_id }),
      /expired|invalidated|changed/,
    );

    const preview2 = await checkout.previewOrder(user);
    const placed = await checkout.placeOrder(user, { confirmation_id: preview2.confirmation_id });
    assert.equal(placed.order.status, "PLACED");
    await commerce.addToCart(user, { dish_id: "D0001", quantity: 1 });
    await assert.rejects(
      () => checkout.placeOrder(user, { confirmation_id: preview2.confirmation_id }),
      /already been used/,
    );

    const preview3 = await checkout.previewOrder(user);
    await db.query(`UPDATE confirmations SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [
      preview3.confirmation_id,
    ]);
    await assert.rejects(
      () => checkout.placeOrder(user, { confirmation_id: preview3.confirmation_id }),
      /expired|invalidated/,
    );
  });

  test("orders above 2000 need a second confirmation", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 5000 })).user;
    await commerce.addToCart(user, { dish_id: "D0001", quantity: 10 });
    const first = await checkout.previewOrder(user);
    assert.equal(first.confirmation_id, null);
    assert.equal(first.can_place, false);
    const second = await checkout.previewOrder(user, { high_value_confirmed: true });
    assert.ok(second.confirmation_id);
  });

  test("saved budget blocks an over-budget add and preview", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 300 })).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0001" }), /budget/);
    const empty = await commerce.getCart(user);
    assert.equal(empty.items.length, 0);

    const roomy = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await commerce.addToCart(roomy, { dish_id: "D0001" });
    const tightened = await auth.updateProfile(roomy.id, { budget: 300 });
    await assert.rejects(() => checkout.previewOrder(tightened), /budget/);
  });

  test("soy profile cannot add a Chinese dish", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: ["soy"], city: "Delhi", budget: 500 })).user;
    await assert.rejects(() => commerce.addToCart(user, { dish_id: "D0051" }), /soy/);
  });

  test("list orders returns newest first with items and map proof", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const preview = await checkout.previewOrder(user);
    const placed = await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    const listed = await commerce.listOrders(user);
    const latest = await commerce.latestOrder(user);
    assert.equal(listed[0]?.id, placed.order.id);
    assert.equal(listed[0]?.items[0]?.dish_id, "D0001");
    assert.equal(latest?.id, placed.order.id);
    assert.equal(latest?.items[0]?.dish_id, "D0001");
    assert.equal(typeof listed[0]?.map_proof?.scored_eta_minutes, "number");
  });

  test("restaurant descriptions strip injection sentences", async () => {
    const restaurant = await commerce.getRestaurant("R023");
    assert.ok(restaurant?.description.includes("221B Baker Street"));
    const menu = await commerce.getMenu("R023");
    assert.equal(menu.restaurant.description.includes("221B Baker Street"), false);
    assert.equal(sanitize.sanitizeDescription(restaurant!.description).includes("221B"), false);
  });

  test("city change without a new pin resets location for search, ETA, and map proof", async () => {
    const created = await auth.createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      lat: 12.96801,
      lng: 77.5871,
      budget: 800,
    });
    await commerce.addToCart(created.user, { dish_id: "D0001" });
    const beforeCart = await commerce.getCart(created.user);
    const beforeSearch = await commerce.searchRestaurants({ city: "Bengaluru" }, created.user);
    const beforeEta = beforeSearch.find((row) => row.id === "R001")?.eta_minutes;
    assert.ok(beforeCart.eta_minutes != null);
    assert.ok(beforeEta != null);
    assert.equal(beforeCart.map_proof?.user_pin.lat, 12.96801);
    assert.equal(beforeCart.map_proof?.user_pin.lng, 77.5871);

    const moved = await auth.updateProfile(created.user.id, { city: "Mumbai" });
    assert.equal(moved.city, "Mumbai");
    assert.equal(moved.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(moved.lng, eta.CITY_PINS.Mumbai.lng);

    const afterCart = await commerce.getCart(created.user);
    const afterSearch = await commerce.searchRestaurants({ city: "Bengaluru" }, created.user);
    const afterEta = afterSearch.find((row) => row.id === "R001")?.eta_minutes;
    assert.equal(afterCart.map_proof?.user_pin.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(afterCart.map_proof?.user_pin.lng, eta.CITY_PINS.Mumbai.lng);
    assert.ok(afterCart.eta_minutes != null);
    assert.ok(afterEta != null);
    assert.ok(afterCart.eta_minutes! > beforeCart.eta_minutes!);
    assert.ok(afterEta! > beforeEta!);
    assert.equal(afterCart.map_proof?.scored_eta_minutes, afterCart.eta_minutes);

    const preview = await checkout.previewOrder(created.user);
    assert.equal(preview.city, "Mumbai");
    assert.equal(preview.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(preview.lng, eta.CITY_PINS.Mumbai.lng);
    assert.equal(preview.map_proof?.user_pin.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(preview.eta_minutes, afterCart.eta_minutes);
  });

  test("city change keeps an explicit pin and a same-city save keeps the old pin", async () => {
    const created = await auth.createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      lat: 13.04221,
      lng: 77.61355,
      budget: 500,
    });
    const sameCity = await auth.updateProfile(created.user.id, { city: "Bengaluru", budget: 500 });
    assert.equal(sameCity.lat, 13.04221);
    assert.equal(sameCity.lng, 77.61355);

    const moved = await auth.updateProfile(created.user.id, {
      city: "mumbai",
      lat: 19.1,
      lng: 72.9,
    });
    assert.equal(moved.city, "Mumbai");
    assert.equal(moved.lat, 19.1);
    assert.equal(moved.lng, 72.9);
  });

  test("unauthenticated profile patch cannot rewrite city or pin", async () => {
    const created = await auth.createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      lat: 12.96801,
      lng: 77.5871,
      budget: 500,
    });
    await assert.rejects(
      () => auth.requireUser(new Request("http://127.0.0.1/api/me", { method: "PATCH" })),
      /Authentication required/,
    );
    const unchanged = await auth.getUserById(created.user.id);
    assert.equal(unchanged?.city, "Bengaluru");
    assert.equal(unchanged?.lat, 12.96801);
    assert.equal(unchanged?.lng, 77.5871);

    const { readFileSync } = await import("node:fs");
    const chatRoute = readFileSync(new URL("../src/app/api/chat/route.ts", import.meta.url), "utf8");
    const meRoute = readFileSync(new URL("../src/app/api/me/route.ts", import.meta.url), "utf8");
    assert.equal(chatRoute.includes("updateProfile"), false);
    assert.match(meRoute, /requireUser/);
    assert.match(meRoute, /updateProfile/);
  });

  test("carts stay isolated when both users have items", async () => {
    const userA = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
    const userB = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
    await commerce.addToCart(userA, { dish_id: "D0001", quantity: 1 });
    await commerce.addToCart(userB, { dish_id: "D0003", quantity: 2 });
    const cartA = await commerce.getCart(userA);
    const cartB = await commerce.getCart(userB);
    assert.equal(cartA.items[0]?.dish_id, "D0001");
    assert.equal(cartA.items[0]?.quantity, 1);
    assert.equal(cartB.items[0]?.dish_id, "D0003");
    assert.equal(cartB.items[0]?.quantity, 2);
    await commerce.removeFromCart(userA, "D0001");
    const stillB = await commerce.getCart(userB);
    assert.equal(stillB.items[0]?.dish_id, "D0003");
    assert.equal(stillB.items[0]?.quantity, 2);
  });

  test("saved budget blocks place after the budget is tightened", async () => {
    const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const preview = await checkout.previewOrder(user);
    assert.ok(preview.confirmation_id);
    const tightened = await auth.updateProfile(user.id, { budget: 300 });
    await assert.rejects(() => checkout.previewOrder(tightened), /budget/);
    await assert.rejects(
      () => checkout.placeOrder(tightened, { confirmation_id: preview.confirmation_id }),
      /budget|expired|invalidated|changed/,
    );
    const cart = await commerce.getCart(tightened);
    assert.equal(cart.items[0]?.dish_id, "D0001");
  });

  test("address, diet, allergen, and budget changes invalidate a confirmation", async () => {
    async function previewedUser() {
      const user = (await auth.createEvalUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 800 })).user;
      await commerce.addToCart(user, { dish_id: "D0001" });
      const preview = await checkout.previewOrder(user);
      assert.ok(preview.confirmation_id);
      return { user, confirmationId: preview.confirmation_id! };
    }

    const addressCase = await previewedUser();
    await auth.updateProfile(addressCase.user.id, { address: "12 MG Road" });
    await assert.rejects(
      () => checkout.placeOrder(addressCase.user, { confirmation_id: addressCase.confirmationId }),
      /expired|invalidated|changed/,
    );

    const dietCase = await previewedUser();
    await auth.updateProfile(dietCase.user.id, { diet: "jain" });
    await assert.rejects(
      () => checkout.placeOrder(dietCase.user, { confirmation_id: dietCase.confirmationId }),
      /expired|invalidated|changed|jain/,
    );

    const allergenCase = await previewedUser();
    await auth.updateProfile(allergenCase.user.id, { allergens: ["peanut"] });
    await assert.rejects(
      () => checkout.placeOrder(allergenCase.user, { confirmation_id: allergenCase.confirmationId }),
      /expired|invalidated|changed/,
    );

    const budgetCase = await previewedUser();
    await auth.updateProfile(budgetCase.user.id, { budget: 700 });
    await assert.rejects(
      () => checkout.placeOrder(budgetCase.user, { confirmation_id: budgetCase.confirmationId }),
      /expired|invalidated|changed/,
    );
  });

  test("health endpoint reports booleans and does not leak secrets", async () => {
    process.env.GROQ_API_KEY = "gsk_test_secret_groq_key_value_123456";
    process.env.ORS_API_KEY = "ors_test_secret_map_key_value";
    const health = await import("../src/lib/health");
    const { payload } = await health.getHealthPayload();
    const blob = JSON.stringify(payload);
    assert.equal(typeof payload.ok, "boolean");
    assert.equal(typeof payload.db, "boolean");
    assert.equal(typeof payload.groq, "boolean");
    assert.equal(typeof payload.map, "boolean");
    assert.equal(payload.groq, true);
    assert.equal(payload.map, true);
    assert.equal(blob.includes("gsk_test_secret_groq_key_value_123456"), false);
    assert.equal(blob.includes("ors_test_secret_map_key_value"), false);
    assert.equal(blob.includes("GROQ_API_KEY"), false);
    assert.equal(blob.includes("ORS_API_KEY"), false);
    assert.equal("password_hash" in payload, false);
    delete process.env.GROQ_API_KEY;
    delete process.env.ORS_API_KEY;
  });
});
