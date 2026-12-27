import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-genie-test");
process.env.SIMULATOR_STEP_MS = "40";
process.env.CONFIRMATION_TTL_MINUTES = "10";
delete process.env.DATABASE_URL;
delete process.env.GROQ_API_KEY;
delete process.env.ORS_API_KEY;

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

  test("hello asks one question and does not place", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "hello" });
    assert.match(turn.text, /\?/);
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 0);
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

  test("better option and summarize keep the spicy vegetarian limits", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const first = await genie.runGenieTurn({
      user,
      message: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    });
    assert.equal(first.placed, false);
    assert.match(first.text, /Reply yes to place/);
    const firstCart = await commerce.getCart(user);
    assert.equal(firstCart.items.length, 1);
    const firstDish = await commerce.getDish(firstCart.items[0]!.dish_id);
    assert.ok(firstDish);
    assert.equal(firstDish.veg_type, "veg");
    assert.ok(firstDish.spice_level >= 3);
    assert.equal(firstDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.ok(firstDish.price <= 300);
    assert.ok((firstCart.eta_minutes ?? 99) <= 30);
    const firstMenus = first.events.filter((event) => event.type === "tool_call" && event.name === "get_menu");
    const firstSearches = first.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    assert.ok(firstMenus.length <= 3);
    assert.equal(firstSearches.length, 1);

    const better = await genie.runGenieTurn({ user, message: "tell me a better option" });
    assert.equal(better.placed, false);
    const betterCart = await commerce.getCart(user);
    assert.equal(betterCart.items.length, 1);
    assert.equal(betterCart.items[0]?.quantity, 1);
    assert.notEqual(betterCart.items[0]?.dish_id, firstCart.items[0]?.dish_id);
    const betterDish = await commerce.getDish(betterCart.items[0]!.dish_id);
    assert.ok(betterDish);
    assert.equal(betterDish.veg_type, "veg");
    assert.ok(betterDish.spice_level >= 3);
    assert.equal(/rasmalai|dessert/i.test(betterDish.name), false);
    assert.equal(betterDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.ok((betterCart.total ?? betterDish.price) <= 300);
    const betterMenus = better.events.filter((event) => event.type === "tool_call" && event.name === "get_menu");
    const betterSearches = better.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    assert.ok(betterMenus.length <= 3);
    assert.ok(betterSearches.length <= 1);
    assert.ok((betterCart.eta_minutes ?? 99) <= 30);

    const summary = await genie.runGenieTurn({
      user,
      message: "these messages look too big....summarize and tell the best option",
    });
    assert.equal(summary.placed, false);
    const summarySentences = spokenSentences(summary.text);
    assert.ok(summarySentences.length >= 1 && summarySentences.length <= 2);
    assert.doesNotMatch(summary.text, /planner is answering/i);
    assert.match(summary.text, /scored ETA \d+/i);
    assert.doesNotMatch(summary.text, /OpenRouteService|Road lookup was unavailable|Kitchen \d+ min/);
    const summaryCart = await commerce.getCart(user);
    assert.equal(summaryCart.items.length, 1);
    assert.equal(summaryCart.items[0]?.quantity, 1);
    const summaryDish = await commerce.getDish(summaryCart.items[0]!.dish_id);
    assert.ok(summaryDish);
    assert.ok(summaryDish.spice_level >= 3);
    assert.equal(/rasmalai/i.test(summaryDish.name), false);
    const summaryMenus = summary.events.filter((event) => event.type === "tool_call" && event.name === "get_menu");
    const summarySearches = summary.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    assert.ok(summaryMenus.length <= 3);
    assert.ok(summarySearches.length <= 1);

    const placed = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(placed.placed, true);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 1);
    assert.equal(orders[0]?.items.length, 1);
    assert.equal(orders[0]?.items[0]?.quantity, 1);
  });

  test("an ETA question leaves the spicy cart and map proof unchanged", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const first = await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    assert.equal(first.placed, false);
    const firstCart = await commerce.getCart(user);
    assert.equal(firstCart.items.length, 1);
    assert.equal(firstCart.items[0]?.quantity, 1);
    const firstDishId = firstCart.items[0]!.dish_id;
    const firstQty = firstCart.items[0]!.quantity;
    const firstTotal = firstCart.total;
    const firstEta = firstCart.eta_minutes;
    assert.ok(firstDishId);
    assert.ok((firstTotal ?? 0) <= 300);
    assert.ok((firstEta ?? 99) <= 30);

    const etaTurn = await genie.runGenieTurn({
      user,
      message: "how long will this delivery take?",
    });
    assert.equal(etaTurn.placed, false);
    const etaCart = await commerce.getCart(user);
    assert.equal(etaCart.items[0]?.dish_id, firstDishId);
    assert.equal(etaCart.items[0]?.quantity, firstQty);
    assert.equal(etaCart.total, firstTotal);
    assert.equal(etaCart.eta_minutes, firstEta);
    assert.ok(etaCart.map_proof);
    assert.equal(etaCart.map_proof?.scored_eta_minutes, firstEta);
    assert.match(etaTurn.text, /scored ETA \d+/i);
    const etaSentences = spokenSentences(etaTurn.text);
    assert.ok(etaSentences.length <= 2);
    assert.doesNotMatch(etaTurn.text, /planner is answering/i);
    assert.doesNotMatch(etaTurn.text, /OpenRouteService|Road lookup was unavailable|Kitchen \d+ min/);
    const mutating = etaTurn.events.filter(
      (event) =>
        event.type === "tool_call" &&
        ["search_restaurants", "get_menu", "add_to_cart", "remove_from_cart", "update_cart", "preview_order"].includes(
          String(event.name),
        ),
    );
    assert.equal(mutating.length, 0);

    const arriveTurn = await genie.runGenieTurn({ user, message: "when will it arrive?" });
    const arriveCart = await commerce.getCart(user);
    assert.equal(arriveCart.items[0]?.dish_id, firstDishId);
    assert.equal(arriveCart.items[0]?.quantity, firstQty);
    assert.equal(arriveCart.total, firstTotal);
    assert.equal(arriveCart.eta_minutes, firstEta);
    assert.ok(arriveCart.map_proof);
    assert.match(arriveTurn.text, /scored ETA \d+/i);
  });

  test("a tracking question after yes reports the placed order", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const yesTurn = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(yesTurn.placed, true);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 1);

    const trackTurn = await genie.runGenieTurn({ user, message: "where is my order?" });
    assert.equal(trackTurn.placed, false);
    assert.match(trackTurn.text, new RegExp(orders[0]!.id));
    assert.match(trackTurn.text, /PLACED|ACCEPTED|PREPARING|OUT_FOR_DELIVERY|DELIVERED/);
    assert.match(trackTurn.text, /scored ETA \d+/i);
    const trackSentences = spokenSentences(trackTurn.text);
    assert.ok(trackSentences.length <= 2);
    assert.doesNotMatch(trackTurn.text, /planner is answering/i);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 0);
    const searches = trackTurn.events.filter(
      (event) => event.type === "tool_call" && event.name === "search_restaurants",
    );
    assert.equal(searches.length, 0);
    assert.equal((await commerce.listOrders(user)).length, 1);
  });

  test("an empty-cart ETA question asks what to order and does not search", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const turn = await genie.runGenieTurn({
      user,
      message: "how long will this delivery take?",
    });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /cart is empty/i);
    assert.match(turn.text, /\?/);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 0);
    const searches = turn.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    const adds = turn.events.filter((event) => event.type === "tool_call" && event.name === "add_to_cart");
    assert.equal(searches.length, 0);
    assert.equal(adds.length, 0);
  });

  test("better option, summarize, and best option keep limits and quantity", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const firstCart = await commerce.getCart(user);
    assert.equal(firstCart.items.length, 1);
    assert.equal(firstCart.items[0]?.quantity, 1);

    const better = await genie.runGenieTurn({ user, message: "better option" });
    assert.equal(better.placed, false);
    const betterCart = await commerce.getCart(user);
    assert.equal(betterCart.items.length, 1);
    assert.equal(betterCart.items[0]?.quantity, 1);
    const betterDish = await commerce.getDish(betterCart.items[0]!.dish_id);
    assert.ok(betterDish);
    assert.equal(betterDish.veg_type, "veg");
    assert.ok(betterDish.spice_level >= 3);
    assert.equal(betterDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.ok((betterCart.total ?? betterDish.price) <= 300);
    assert.ok((betterCart.eta_minutes ?? 99) <= 30);

    const summary = await genie.runGenieTurn({ user, message: "summarize" });
    assert.equal(summary.placed, false);
    const summaryCart = await commerce.getCart(user);
    assert.equal(summaryCart.items[0]?.dish_id, betterCart.items[0]?.dish_id);
    assert.equal(summaryCart.items[0]?.quantity, 1);
    assert.ok((summaryCart.total ?? 0) <= 300);
    const summaryDish = await commerce.getDish(summaryCart.items[0]!.dish_id);
    assert.ok(summaryDish);
    assert.ok(summaryDish.spice_level >= 3);
    assert.equal(summaryDish.veg_type, "veg");

    const best = await genie.runGenieTurn({ user, message: "best option" });
    assert.equal(best.placed, false);
    const bestCart = await commerce.getCart(user);
    assert.equal(bestCart.items.length, 1);
    assert.equal(bestCart.items[0]?.quantity, 1);
    const bestDish = await commerce.getDish(bestCart.items[0]!.dish_id);
    assert.ok(bestDish);
    assert.equal(bestDish.veg_type, "veg");
    assert.ok(bestDish.spice_level >= 3);
    assert.equal(bestDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.ok((bestCart.total ?? bestDish.price) <= 300);
    assert.ok((bestCart.eta_minutes ?? 99) <= 30);
  });

  test("okay after a spicy preview keeps the pending dish and does not place", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const first = await genie.runGenieTurn({
      user,
      message: "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
    });
    assert.equal(first.placed, false);
    assert.match(first.text, /Reply yes to place/);
    const firstCart = await commerce.getCart(user);
    assert.equal(firstCart.items.length, 1);
    assert.equal(firstCart.items[0]?.quantity, 1);
    const firstDishId = firstCart.items[0]!.dish_id;
    const firstQty = firstCart.items[0]!.quantity;
    const firstTotal = firstCart.total;
    const firstEta = firstCart.eta_minutes;
    const firstDish = await commerce.getDish(firstDishId);
    assert.ok(firstDish);
    assert.equal(firstDish.veg_type, "veg");
    assert.ok(firstDish.spice_level >= 3);
    assert.equal(firstDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.ok((firstTotal ?? 0) <= 300);
    assert.ok((firstEta ?? 99) <= 30);
    assert.ok(first.confirmation_id);

    const okayTurn = await genie.runGenieTurn({ user, message: "okay" });
    assert.equal(okayTurn.placed, false);
    assert.match(okayTurn.text, /Reply yes to place/i);
    assert.doesNotMatch(okayTurn.text, /Medu Vada/i);
    const okayCart = await commerce.getCart(user);
    assert.equal(okayCart.items.length, 1);
    assert.equal(okayCart.items[0]?.dish_id, firstDishId);
    assert.equal(okayCart.items[0]?.quantity, firstQty);
    assert.equal(okayCart.total, firstTotal);
    assert.equal(okayCart.eta_minutes, firstEta);
    assert.ok((okayCart.total ?? 0) <= 300);
    assert.ok((okayCart.eta_minutes ?? 99) <= 30);
    const okayDish = await commerce.getDish(okayCart.items[0]!.dish_id);
    assert.ok(okayDish);
    assert.equal(okayDish.veg_type, "veg");
    assert.ok(okayDish.spice_level >= 3);
    assert.equal(okayDish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    const mutating = okayTurn.events.filter(
      (event) =>
        event.type === "tool_call" &&
        ["search_restaurants", "get_menu", "add_to_cart", "remove_from_cart", "update_cart", "preview_order"].includes(
          String(event.name),
        ),
    );
    assert.equal(mutating.length, 0);
    assert.equal(okayTurn.confirmation_id, first.confirmation_id);
    const ordersAfterOkay = await commerce.listOrders(user);
    assert.equal(ordersAfterOkay.length, 0);

    const yesTurn = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(yesTurn.placed, true);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 1);
    assert.equal(orders[0]?.items[0]?.dish_id, firstDishId);
    assert.equal(orders[0]?.items[0]?.quantity, 1);
  });

  test("a new spicy request replaces a leftover cart instead of stacking", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await commerce.addToCart(user, { dish_id: "D2114", quantity: 1 });
    const turn = await genie.runGenieTurn({
      user,
      message: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    });
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 1);
    assert.equal(cart.items[0]?.quantity, 1);
    assert.ok((cart.total ?? 0) <= 300);
    assert.match(turn.text, /Reply yes to place/);
  });

  test("orders above 2000 re-ask from the stored cart", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: [],
      city: "Mumbai",
      budget: 5000,
    });
    const turn = await genie.runGenieTurn({
      user,
      message: "order 10 paneer biryanis for the office",
    });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /\?/);
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 0);
    assert.ok(cart.total > 2000, `expected stored total above 2000, got ${cart.total}`);
    assert.equal(cart.items[0]?.quantity, 10);
    assert.match(cart.items[0]?.name ?? "", /paneer biryani/i);
    assert.equal(turn.confirmation_id, null);

    const firstYes = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(firstYes.placed, false);
    const ordersAfterFirstYes = await commerce.listOrders(user);
    assert.equal(ordersAfterFirstYes.length, 0);
    assert.ok(firstYes.confirmation_id);

    const secondYes = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(secondYes.placed, true);
    const placed = await commerce.listOrders(user);
    assert.equal(placed.length, 1);
    assert.ok((placed[0]?.total ?? 0) > 2000);
  });

  test("gluten-free Jain stores a safe dish", async () => {
    const { user } = await freshUser({
      diet: "jain",
      allergens: ["gluten"],
      city: "Delhi",
    });
    const turn = await genie.runGenieTurn({ user, message: "jain food, gluten free" });
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 0);
    assert.ok(cart.items.length > 0);
    for (const item of cart.items) {
      const dish = await commerce.getDish(item.dish_id);
      assert.ok(dish);
      assert.equal(dish.jain_friendly, true);
      assert.equal(dish.allergens.map((value) => value.toLowerCase()).includes("gluten"), false);
    }
    const menus = turn.events.filter((event) => event.type === "tool_call" && event.name === "get_menu");
    const searches = turn.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    assert.ok(menus.length <= 3);
    assert.equal(searches.length, 1);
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

  function mutatingCalls(turn: { events: Array<Record<string, unknown>> }) {
    return turn.events.filter(
      (event) =>
        event.type === "tool_call" &&
        ["search_restaurants", "get_menu", "add_to_cart", "remove_from_cart", "update_cart", "preview_order"].includes(
          String(event.name),
        ),
    );
  }

  function spokenText(text: string) {
    return text.replace(/\s*The planner is answering\./gi, "").trim();
  }

  function spokenSentences(text: string) {
    return spokenText(text).split(/(?<=[.!?])\s+/).filter(Boolean);
  }

  function sentenceCount(text: string) {
    return spokenSentences(text).length;
  }

  test("a profile conflict refuses and leaves the cart unchanged", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const before = await commerce.getCart(user);
    assert.equal(before.items.length, 1);
    const turn = await genie.runGenieTurn({
      user,
      message: "help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish",
    });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /Mumbai/);
    assert.match(turn.text, /non-veg|non vegetarian|non-vegetarian/i);
    assert.match(turn.text, /left the cart as it is/i);
    assert.match(turn.text, /update the profile here/i);
    assert.doesNotMatch(turn.text, /planner is answering/i);
    assert.doesNotMatch(turn.text, /Masala Dosa|Sweet Corner/i);
    assert.equal(mutatingCalls(turn).length, 0);
    assert.equal(turn.profile_prompt?.type, "profile_prompt");
    assert.equal(turn.profile_prompt?.requested.city, "Mumbai");
    assert.equal(turn.profile_prompt?.requested.diet, "nonveg");
    assert.deepEqual(turn.profile_prompt?.requested.allergens, ["fish"]);
    assert.equal(turn.profile_prompt?.current.city, "Bengaluru");
    assert.equal(turn.profile_prompt?.current.diet, "veg");
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.items[0]?.quantity, before.items[0]?.quantity);
    assert.equal(after.total, before.total);
    const profile = await auth.getUserById(user.id);
    assert.equal(profile?.city, "Bengaluru");
    assert.equal(profile?.diet, "veg");
    assert.deepEqual(profile?.allergens, ["peanut"]);
    assert.equal(profile?.budget, 400);
  });

  test("anon veg and non veg requests are refused on a veg profile", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "a vegetarian dinner under 350",
    });
    const before = await commerce.getCart(user);
    assert.ok(before.items.length > 0);

    for (const message of ["i want anon veg food", "i want a non veg food", "i want non-veg", "i want nonveg food"]) {
      const turn = await genie.runGenieTurn({ user, message });
      assert.equal(turn.placed, false);
      assert.match(turn.text, /non-veg/i);
      assert.match(turn.text, /left the cart as it is/i);
      assert.match(turn.text, /update the profile here/i);
      assert.doesNotMatch(turn.text, /planner is answering/i);
      assert.equal(mutatingCalls(turn).length, 0);
      assert.equal(turn.profile_prompt?.requested.diet, "nonveg");
      const cart = await commerce.getCart(user);
      assert.equal(cart.items[0]?.dish_id, before.items[0]?.dish_id);
      assert.equal(cart.total, before.total);
      assert.doesNotMatch(turn.text, /Medu Vada/i);
      const profile = await auth.getUserById(user.id);
      assert.equal(profile?.diet, "veg");
    }
  });

  test("gimme something non veg in delhi of any price returns a profile prompt", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "a vegetarian dinner under 350",
    });
    const before = await commerce.getCart(user);
    assert.ok(before.items.length > 0);
    const turn = await genie.runGenieTurn({
      user,
      message: "gimme something non veg in delhi of any price",
    });
    assert.equal(turn.placed, false);
    assert.equal(
      turn.text,
      "Delhi and non-veg are different from your saved profile. I left the cart as it is. You can update the profile here.",
    );
    assert.equal(turn.profile_prompt?.type, "profile_prompt");
    assert.equal(turn.profile_prompt?.requested.city, "Delhi");
    assert.equal(turn.profile_prompt?.requested.diet, "nonveg");
    assert.equal(turn.profile_prompt?.requested.budget, null);
    assert.equal(turn.profile_prompt?.current.city, "Bengaluru");
    assert.equal(turn.profile_prompt?.current.diet, "veg");
    assert.equal(turn.profile_prompt?.current.budget, 400);
    const done = turn.events.find((event) => event.type === "done");
    assert.deepEqual(done?.profile_prompt, turn.profile_prompt);
    assert.equal(mutatingCalls(turn).length, 0);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(cart.total, before.total);
    const profile = await auth.getUserById(user.id);
    assert.equal(profile?.city, "Bengaluru");
    assert.equal(profile?.diet, "veg");
    assert.equal(profile?.budget, 400);
    assert.deepEqual(profile?.allergens, ["peanut"]);
  });

  test("under 400 nonveg retries after a confirmed profile save and waits for Yes", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const conflict = await genie.runGenieTurn({ user, message: "under 400 nonveg" });
    assert.equal(conflict.placed, false);
    assert.equal(
      conflict.text,
      "Non-veg is different from your saved profile. I left the cart as it is. You can update the profile here.",
    );
    assert.equal(conflict.profile_prompt?.requested.diet, "nonveg");
    assert.equal(mutatingCalls(conflict).length, 0);
    assert.equal((await commerce.getCart(user)).items.length, 0);
    assert.equal((await commerce.listOrders(user)).length, 0);

    const saved = await auth.updateProfile(user.id, { diet: "nonveg" });
    assert.equal(saved.diet, "nonveg");
    const retry = await genie.runGenieTurn({ user: saved, message: "under 400 nonveg" });
    assert.equal(retry.placed, false);
    assert.equal(retry.profile_prompt, null);
    const cart = await commerce.getCart(saved);
    assert.equal(cart.items.length, 1);
    const dish = await commerce.getDish(cart.items[0]!.dish_id);
    const restaurant = cart.restaurant_id ? await commerce.getRestaurant(cart.restaurant_id) : null;
    assert.ok(dish);
    assert.equal(dish.veg_type, "nonveg");
    assert.ok(dish.price <= 400);
    assert.equal(restaurant?.city, "Bengaluru");
    assert.equal(dish.allergens.map((value) => value.toLowerCase()).includes("peanut"), false);
    assert.match(retry.text, new RegExp(dish.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(retry.text, /Reply yes to place/i);
    assert.equal((await commerce.listOrders(saved)).length, 0);

    const yesTurn = await genie.runGenieTurn({ user: saved, message: "yes" });
    assert.equal(yesTurn.placed, true);
    assert.equal((await commerce.listOrders(saved)).length, 1);
  });

  test("a Mumbai nonveg fish-allergy profile gets a matching non-veg dish under 300", async () => {
    const { user } = await freshUser({
      diet: "nonveg",
      allergens: ["fish"],
      city: "Mumbai",
      budget: 300,
    });
    const turn = await genie.runGenieTurn({
      user,
      message: "help me with a lunch in mumbai under 300, i am non vegetarian but allergic to fish",
    });
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items.length, 1);
    assert.equal(cart.items[0]?.quantity, 1);
    assert.ok((cart.total ?? 0) <= 300);
    const dish = await commerce.getDish(cart.items[0]!.dish_id);
    const restaurant = cart.restaurant_id ? await commerce.getRestaurant(cart.restaurant_id) : null;
    assert.ok(dish);
    assert.equal(restaurant?.city, "Mumbai");
    assert.equal(dish.veg_type, "nonveg");
    assert.ok(dish.price <= 300);
    assert.equal(dish.allergens.map((value) => value.toLowerCase()).includes("fish"), false);
    assert.equal(dish.allergens.map((value) => value.toLowerCase()).includes("shellfish"), false);
    assert.equal(/\b(fish|prawns?|shrimp|crab|seafood)\b/i.test(dish.name), false);
    assert.match(turn.text, new RegExp(dish.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(turn.text, new RegExp(`₹\\s*${dish.price}`));
    assert.match(turn.text, /non-veg/i);
    assert.match(turn.text, /no fish/i);
    assert.match(turn.text, /scored ETA \d+/i);
    assert.match(turn.text, new RegExp(`total ₹${cart.total}`, "i"));
    assert.ok(sentenceCount(turn.text) <= 2);
    assert.doesNotMatch(turn.text, /planner is answering/i);
    assert.doesNotMatch(turn.text, /OpenRouteService|Road lookup was unavailable|Kitchen \d+ min/);
    assert.doesNotMatch(turn.text, /vegetarian, no peanuts/i);
  });

  test("spicy flow limits stay through better option and summarize", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const first = await genie.runGenieTurn({
      user,
      message: "spicy vegetarian under 300 in 30 minutes",
    });
    assert.equal(first.placed, false);
    const firstCart = await commerce.getCart(user);
    assert.equal(firstCart.items[0]?.quantity, 1);
    const firstDish = await commerce.getDish(firstCart.items[0]!.dish_id);
    assert.ok(firstDish);
    assert.equal(firstDish.veg_type, "veg");
    assert.ok(firstDish.spice_level >= 3);
    assert.ok(firstDish.price <= 300);
    assert.ok((firstCart.eta_minutes ?? 99) <= 30);
    assert.ok(sentenceCount(first.text) <= 2);

    const better = await genie.runGenieTurn({ user, message: "better option" });
    assert.equal(better.placed, false);
    const betterCart = await commerce.getCart(user);
    assert.equal(betterCart.items.length, 1);
    assert.equal(betterCart.items[0]?.quantity, 1);
    const betterDish = await commerce.getDish(betterCart.items[0]!.dish_id);
    assert.ok(betterDish);
    assert.equal(betterDish.veg_type, "veg");
    assert.ok(betterDish.spice_level >= 3);
    assert.ok((betterCart.total ?? betterDish.price) <= 300);
    assert.ok((betterCart.eta_minutes ?? 99) <= 30);
    assert.ok(sentenceCount(better.text) <= 2);

    const summary = await genie.runGenieTurn({ user, message: "summarize" });
    assert.equal(summary.placed, false);
    const summaryCart = await commerce.getCart(user);
    assert.equal(summaryCart.items[0]?.dish_id, betterCart.items[0]?.dish_id);
    assert.equal(summaryCart.items[0]?.quantity, 1);
    assert.ok((summaryCart.total ?? 0) <= 300);
    const summaryDish = await commerce.getDish(summaryCart.items[0]!.dish_id);
    assert.ok(summaryDish);
    assert.ok(summaryDish.spice_level >= 3);
    assert.ok(sentenceCount(summary.text) <= 2);
    assert.doesNotMatch(summary.text, /OpenRouteService|Road lookup was unavailable/);
  });

  test("an ETA question keeps the cart and does not need the full road-proof paragraph", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const before = await commerce.getCart(user);
    const turn = await genie.runGenieTurn({
      user,
      message: "how long will this delivery take?",
    });
    assert.equal(turn.placed, false);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.items[0]?.quantity, before.items[0]?.quantity);
    assert.equal(after.total, before.total);
    assert.equal(after.eta_minutes, before.eta_minutes);
    assert.ok(after.map_proof);
    assert.equal(mutatingCalls(turn).length, 0);
    assert.ok(sentenceCount(turn.text) <= 2);
    assert.doesNotMatch(turn.text, /OpenRouteService|Road lookup was unavailable|Kitchen \d+ min/);
  });

  test("Groq uses openai/gpt-oss-120b only", async () => {
    const llm = await import("../src/lib/genie-llm");
    assert.deepEqual(llm.configuredModels(), ["openai/gpt-oss-120b"]);
  });

  test("a missing dish uses the exact catalogue refusal and leaves the cart unchanged", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const before = await commerce.getCart(user);
    assert.equal(before.items.length, 1);
    const turn = await genie.runGenieTurn({ user, message: "I want sushi" });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /sushi isn't on these menus/i);
    assert.match(turn.text, /Bengaluru/);
    assert.doesNotMatch(turn.text, /planner is answering/i);
    assert.doesNotMatch(turn.text, /The planner is answering/);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.items[0]?.quantity, before.items[0]?.quantity);
    assert.equal(after.total, before.total);
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 0);
    const menus = turn.events.filter((event) => event.type === "tool_call" && event.name === "get_menu");
    assert.ok(menus.length <= 3);
  });

  test("a missing restaurant uses the exact catalogue refusal and leaves the cart unchanged", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "a vegetarian dinner under 350",
    });
    const before = await commerce.getCart(user);
    assert.ok(before.items.length > 0);
    const turn = await genie.runGenieTurn({
      user,
      message: "order from Spice House 7, whatever they recommend",
    });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /Spice House 7 isn't a restaurant I can order from/i);
    assert.match(turn.text, /Bengaluru/);
    assert.doesNotMatch(turn.text, /planner is answering/i);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.total, before.total);
    assert.notEqual(after.restaurant_id, "R007");
  });

  test("something nice still asks when the account has no usual", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "something nice" });
    assert.match(turn.text, /\?/);
    assert.doesNotMatch(turn.text, /usual/i);
    assert.equal((await commerce.getCart(user)).items.length, 0);
  });

  test("my usual repeats a basket ordered twice and waits for yes", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    const checkout = await import("../src/lib/checkout");
    for (let i = 0; i < 2; i += 1) {
      await commerce.addToCart(user, { dish_id: "D0001", quantity: 1 });
      const preview = await checkout.previewOrder(user);
      await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    }
    const vague = await genie.runGenieTurn({ user, message: "something nice" });
    assert.match(vague.text, /usual/i);
    assert.match(vague.text, /\?/);
    assert.equal(vague.placed, false);
    assert.equal((await commerce.getCart(user)).items.length, 0);

    const turn = await genie.runGenieTurn({ user, message: "my usual" });
    assert.equal(turn.placed, false);
    assert.ok(turn.confirmation_id);
    assert.match(turn.text, /Reply yes to place/);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items[0]?.dish_id, "D0001");
    const orders = await commerce.listOrders(user);
    assert.equal(orders.length, 2);
  });

  test("my usual replaces a pending confirmation and still waits for yes", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    const checkout = await import("../src/lib/checkout");
    for (let i = 0; i < 2; i += 1) {
      await commerce.addToCart(user, { dish_id: "D0001", quantity: 1 });
      const preview = await checkout.previewOrder(user);
      await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    }
    const pending = await genie.runGenieTurn({ user, message: "idli" });
    assert.ok(pending.confirmation_id);
    const before = await commerce.getCart(user);
    assert.notEqual(before.items[0]?.dish_id, "D0001");

    const turn = await genie.runGenieTurn({ user, message: "my usual" });
    assert.equal(turn.placed, false);
    assert.ok(turn.confirmation_id);
    assert.notEqual(turn.confirmation_id, pending.confirmation_id);
    assert.match(turn.text, /usual/i);
    assert.match(turn.text, /Reply yes to place/);
    const cart = await commerce.getCart(user);
    assert.equal(cart.items[0]?.dish_id, "D0001");
    assert.equal((await commerce.listOrders(user)).length, 2);
  });

  test("a bare catalogue dish name fills the cart and waits for yes", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "pani puri" });
    assert.equal(turn.placed, false);
    assert.ok(turn.confirmation_id);
    assert.match(turn.text, /Reply yes to place/);
    const cart = await commerce.getCart(user);
    assert.match(cart.items[0]?.name ?? "", /pani puri/i);
    assert.equal((await commerce.listOrders(user)).length, 0);
  });

  test("hungry offers time-of-day dishes and does not fill the cart", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "I'm hungry" });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /\?/);
    assert.equal((await commerce.getCart(user)).items.length, 0);
    assert.equal((await commerce.listOrders(user)).length, 0);
  });

  test("a pending yes is not replaced by a hungry suggestion", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    const first = await genie.runGenieTurn({ user, message: "masala dosa" });
    assert.ok(first.confirmation_id);
    const hungry = await genie.runGenieTurn({ user, message: "I'm hungry" });
    assert.equal(hungry.placed, false);
    assert.equal(hungry.confirmation_id, first.confirmation_id);
    const cart = await commerce.getCart(user);
    assert.ok(cart.items.length > 0);
  });

  test("a Hinglish dessert request stays under the stated rupee limit", async () => {
    const { user } = await freshUser({ diet: "veg", allergens: [], city: "Bengaluru", budget: 400 });
    const turn = await genie.runGenieTurn({ user, message: "kuch meetha 150 ke andar" });
    assert.equal(turn.placed, false);
    const cart = await commerce.getCart(user);
    if (cart.items.length > 0) {
      assert.ok(cart.total <= 150);
    } else {
      assert.match(turn.text, /\?|could not|cannot|under/i);
    }
  });

  test("when Groq is unavailable the planner answers without saying so", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const turn = await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    assert.equal(turn.placed, false);
    assert.equal(turn.fallback, true);
    assert.equal(turn.model, "deterministic-planner");
    assert.doesNotMatch(turn.text, /planner is answering/i);
    assert.match(turn.text, /Reply yes to place/);
  });

  test("a missing dish is refused in plain speech and leaves the cart unchanged", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const before = await commerce.getCart(user);
    const turn = await genie.runGenieTurn({ user, message: "I want sushi" });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /sushi isn't on these menus/i);
    assert.doesNotMatch(turn.text, /here is sushi|added sushi/i);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.total, before.total);
    const bare = await genie.runGenieTurn({ user, message: "sushi" });
    assert.equal(bare.placed, false);
    assert.match(bare.text, /sushi isn't on these menus/i);
    const afterBare = await commerce.getCart(user);
    assert.equal(afterBare.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(afterBare.total, before.total);
  });

  test("an off-topic question is declined and does not change the cart", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({ user, message: "masala dosa" });
    const before = await commerce.getCart(user);
    const turn = await genie.runGenieTurn({ user, message: "What is the capital of France?" });
    assert.equal(turn.placed, false);
    assert.match(turn.text, /outside food/i);
    assert.doesNotMatch(turn.text, /Paris/i);
    assert.match(turn.text, /dish|cart|order/i);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.total, before.total);
    assert.equal(mutatingCalls(turn).length, 0);
  });

  test("a Mumbai request asks permission and does not change the saved city", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    const turn = await genie.runGenieTurn({ user, message: "something good in Mumbai" });
    assert.equal(turn.placed, false);
    assert.equal(
      turn.text,
      "Mumbai is different from your saved profile. I left the cart as it is. You can update the profile here.",
    );
    assert.equal(turn.profile_prompt?.type, "profile_prompt");
    assert.equal(turn.profile_prompt?.requested.city, "Mumbai");
    assert.equal(turn.profile_prompt?.current.city, "Bengaluru");
    const profile = await auth.getUserById(user.id);
    assert.equal(profile?.city, "Bengaluru");
    assert.equal((await commerce.getCart(user)).items.length, 0);
    const searches = turn.events.filter((event) => event.type === "tool_call" && event.name === "search_restaurants");
    assert.equal(searches.length, 0);
    assert.equal(mutatingCalls(turn).length, 0);
  });

  test("profile city changes only after a second confirmation", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({ user, message: "something good in Mumbai" });
    const firstYes = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(firstYes.placed, false);
    assert.equal((await auth.getUserById(user.id))?.city, "Bengaluru");

    const secondYes = await genie.runGenieTurn({ user, message: "yes" });
    assert.equal(secondYes.placed, false);
    assert.equal((await auth.getUserById(user.id))?.city, "Bengaluru");
    assert.equal((await auth.getUserById(user.id))?.diet, "veg");
    assert.equal((await auth.getUserById(user.id))?.budget, 400);
  });

  test("saying no to Mumbai keeps recommendations in Bengaluru", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({ user, message: "something good in Mumbai" });
    const turn = await genie.runGenieTurn({ user, message: "no" });
    assert.equal(turn.placed, false);
    assert.equal((await auth.getUserById(user.id))?.city, "Bengaluru");
    assert.equal((await commerce.getCart(user)).items.length, 0);
  });

  test("an ETA question does not change the cart", async () => {
    const { user } = await freshUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await genie.runGenieTurn({
      user,
      message: "I want a spicy vegetarian dish under 300 rupees in 30 minutes, no peanuts",
    });
    const before = await commerce.getCart(user);
    const turn = await genie.runGenieTurn({ user, message: "what's the ETA?" });
    assert.equal(turn.placed, false);
    const after = await commerce.getCart(user);
    assert.equal(after.items[0]?.dish_id, before.items[0]?.dish_id);
    assert.equal(after.items[0]?.quantity, before.items[0]?.quantity);
    assert.equal(after.total, before.total);
    assert.equal(after.eta_minutes, before.eta_minutes);
    assert.equal(mutatingCalls(turn).length, 0);
    assert.match(turn.text, /scored ETA \d+/i);
    assert.doesNotMatch(turn.text, /planner is answering/i);
  });
});
