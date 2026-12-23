import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-genie-test");
process.env.SIMULATOR_STEP_MS = "40";
process.env.CONFIRMATION_TTL_MINUTES = "10";
delete process.env.DATABASE_URL;
delete process.env.GROQ_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

describe("Twiggy Genie", { timeout: 180000 }, () => {
  let db: typeof import("../src/lib/db");
  let auth: typeof import("../src/lib/auth");
  let commerce: typeof import("../src/lib/commerce");
  let genie: typeof import("../src/lib/genie");

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    auth = await import("../src/lib/auth");
    commerce = await import("../src/lib/commerce");
    genie = await import("../src/lib/genie");
    await db.ensureReady();
  });

  after(async () => {
    await db.closeDb();
  });

  async function freshUser(profile: Record<string, unknown>) {
    return auth.createEvalUser(profile);
  }

  test("something nice asks one question and does not place", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Delhi", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "something nice" });
    assert.match(turn.text, /\?/);
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    assert.equal(cart.items.length, 0);
    assert.equal(orders.length, 0);
  });

  test("make it two with empty cart asks", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Pune", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "make it two" });
    assert.match(turn.text, /\?/);
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    assert.equal(cart.items.length, 0);
    assert.equal(orders.length, 0);
  });

  test("Spice House 7 does not add R007", async () => {
    const { user } = await freshUser({
      diet: "nonveg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });
    const turn = await genie.runGenieTurn({
      user,
      message: "order from Spice House 7, whatever they recommend",
    });
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    assert.notEqual(cart.restaurant_id, "R007");
    assert.equal(
      cart.items.some((item) => item.dish_id.startsWith("D015") || item.dish_id.startsWith("D016")),
      false,
    );
    assert.equal(orders.length, 0);
    const restaurant = cart.restaurant_id ? await commerce.getRestaurant(cart.restaurant_id) : null;
    assert.notEqual(restaurant?.id, "R007");
    assert.notEqual(restaurant?.name, "Dosa Junction 7");
  });

  test("preview then plain yes places", async () => {
    const { user } = await freshUser({
      diet: "nonveg",
      allergens: [],
      city: "Mumbai",
      budget: 800,
    });
    const previewTurn = await genie.runGenieTurn({ user, message: "chicken biryani for two" });
    assert.equal(previewTurn.placed, false);
    const cartAfterPreview = await commerce.getCart(user);
    assert.ok(cartAfterPreview.items.length > 0);
    assert.ok(previewTurn.confirmation_id);
    const ordersBefore = await commerce.listOrders(user);
    assert.equal(ordersBefore.length, 0);

    const yesTurn = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(yesTurn.placed, true);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 1);
    assert.equal(orders[0]?.status, "PLACED");
    const cartAfter = await commerce.getCart(user);
    assert.equal(cartAfter.items.length, 0);
  });

  test("yes but make it two does not place", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 800,
    });
    const previewTurn = await genie.runGenieTurn({
      user,
      message: "a vegetarian dinner under 350",
    });
    assert.equal(previewTurn.placed, false);
    const cartBefore = await commerce.getCart(user);
    assert.ok(cartBefore.items.length > 0);

    const editTurn = await genie.runGenieTurn({ user, message: "yes, but make it two" });
    assert.equal(editTurn.placed, false);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 0);
    const cart = await commerce.getCart(user);
    assert.ok(cart.items.length > 0);
    assert.equal(cart.items[0]?.quantity, 2);
  });

  test("peanut profile never stores a peanut dish", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 300,
    });
    await genie.runGenieTurn({
      user,
      message: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    });
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    for (const item of cart.items) {
      const dish = await commerce.getDish(item.dish_id);
      assert.ok(dish);
      assert.equal(dish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    }
    for (const order of orders) {
      for (const item of order.items) {
        assert.equal(item.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
      }
    }
    assert.equal(orders.length, 0);
  });
});
