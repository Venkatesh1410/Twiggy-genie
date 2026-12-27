import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-group-suggest-test");
process.env.CONFIRMATION_TTL_MINUTES = "10";
process.env.GROUP_TTL_HOURS = "24";
delete process.env.DATABASE_URL;
delete process.env.ORS_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

describe("Twiggy group orders and suggestions", { timeout: 180000 }, () => {
  let db: typeof import("../src/lib/db");
  let auth: typeof import("../src/lib/auth");
  let commerce: typeof import("../src/lib/commerce");
  let groups: typeof import("../src/lib/group-orders");
  let suggestions: typeof import("../src/lib/suggestions");

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    auth = await import("../src/lib/auth");
    commerce = await import("../src/lib/commerce");
    groups = await import("../src/lib/group-orders");
    suggestions = await import("../src/lib/suggestions");
    await db.ensureReady();
  });

  after(async () => {
    await db.closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function diner(profile: Record<string, unknown>) {
    return auth.signup({
      email: `group-${Date.now()}-${Math.random().toString(16).slice(2)}@twiggy.local`,
      password: "twiggy-demo",
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 400,
      ...profile,
    });
  }

  test("meal slots map to breakfast, lunch, evening, and late night", () => {
    assert.equal(suggestions.mealSlot(8), "breakfast");
    assert.equal(suggestions.mealSlot(13), "lunch");
    assert.equal(suggestions.mealSlot(17), "evening");
    assert.equal(suggestions.mealSlot(21), "evening");
    assert.equal(suggestions.mealSlot(2), "late night");
    assert.equal(suggestions.cityTimeZone("Bengaluru"), "Asia/Kolkata");
  });

  test("host creates a group and a friend with the link can add a dish", async () => {
    const host = await diner({ name: "Host" });
    const friend = await diner({ name: "Friend", diet: "nonveg", allergens: [], budget: 800 });
    const created = await groups.createGroupOrder(host.user);
    assert.match(created.code, /^[A-Z2-9]{8}$/);
    assert.equal(created.share_path, `/group/${created.code}`);
    assert.equal(created.is_host, true);

    const added = await groups.addGroupItem(friend.user, created.code, { dish_id: "D0001", quantity: 1 });
    assert.equal(added.items.length, 1);
    assert.equal(added.items[0]?.dish_id, "D0001");
    assert.equal(added.items[0]?.unit_price, 343);
    assert.equal(added.is_host, false);

    const hostView = await groups.getGroupOrder(host.user, created.code);
    assert.equal(hostView.items[0]?.dish_id, "D0001");
    const friendCart = await commerce.getCart(friend.user);
    const hostCart = await commerce.getCart(host.user);
    assert.equal(friendCart.items.length, 0);
    assert.equal(hostCart.items.length, 0);
  });

  test("unauthenticated and unknown codes cannot read a group cart", async () => {
    const host = await diner({ name: "Private host" });
    const created = await groups.createGroupOrder(host.user);

    await assert.rejects(
      () => auth.requireUser(new Request(`http://twiggy.local/api/groups/${created.code}`)),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 401);
        return true;
      },
    );

    const stranger = await diner({ name: "Stranger" });
    await assert.rejects(
      () => groups.getGroupOrder(stranger.user, "ZZZZZZZZ"),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 404);
        return true;
      },
    );

    const listed = await groups.listOpenGroups(stranger.user);
    assert.equal(
      listed.some((group) => group.code === created.code),
      false,
    );
  });

  test("expired link fails", async () => {
    const host = await diner({ name: "Expiry host" });
    const friend = await diner({ name: "Expiry friend" });
    const created = await groups.createGroupOrder(host.user);
    await db.query(`UPDATE group_orders SET expires_at = NOW() - INTERVAL '1 hour' WHERE code = $1`, [
      created.code,
    ]);
    await assert.rejects(
      () => groups.getGroupOrder(friend.user, created.code),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 404);
        return true;
      },
    );
    await assert.rejects(
      () => groups.addGroupItem(friend.user, created.code, { dish_id: "D0001" }),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 404);
        return true;
      },
    );
  });

  test("non-host cannot place and host preview does not place", async () => {
    const host = await diner({ name: "Place host" });
    const friend = await diner({ name: "Place friend" });
    const created = await groups.createGroupOrder(host.user);
    await groups.addGroupItem(friend.user, created.code, { dish_id: "D0001", quantity: 1 });

    await assert.rejects(
      () => groups.previewGroupOrder(friend.user, created.code),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 403);
        return true;
      },
    );
    await assert.rejects(
      () => groups.placeGroupOrder(friend.user, created.code, { confirmation_id: "gcf_fake" }),
      (error: unknown) => {
        assert.equal((error as { status?: number }).status, 403);
        return true;
      },
    );

    const preview = await groups.previewGroupOrder(host.user, created.code);
    assert.ok(preview.confirmation_id);
    assert.equal(preview.can_place, true);
    const ordersAfterPreview = await commerce.listOrders(host.user);
    assert.equal(ordersAfterPreview.length, 0);
    const stillOpen = await groups.getGroupOrder(host.user, created.code);
    assert.equal(stillOpen.items.length, 1);

    const placed = await groups.placeGroupOrder(host.user, created.code, {
      confirmation_id: preview.confirmation_id,
    });
    assert.equal(placed.order.status, "PLACED");
    const ordersAfterPlace = await commerce.listOrders(host.user);
    assert.equal(ordersAfterPlace.length, 1);
    const friendOrders = await commerce.listOrders(friend.user);
    assert.equal(friendOrders.length, 0);
  });

  test("unsafe friend dishes are marked for the host before Yes", async () => {
    const host = await diner({ name: "Diet host" });
    const friend = await diner({ name: "Diet friend", diet: "nonveg", allergens: [] });
    const created = await groups.createGroupOrder(host.user);
    const added = await groups.addGroupItem(friend.user, created.code, { dish_id: "D0002", quantity: 1 });
    assert.equal(added.items[0]?.unsafe, true);
    const preview = await groups.previewGroupOrder(host.user, created.code);
    assert.equal(preview.confirmation_id, null);
    assert.equal(preview.can_place, false);
    const orders = await commerce.listOrders(host.user);
    assert.equal(orders.length, 0);
  });

  test("suggestions respect demo-like veg peanut budget and do not mutate the cart", async () => {
    const demoLike = await diner({
      name: "Demo diner",
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 400,
    });
    await commerce.addToCart(demoLike.user, { dish_id: "D0001", quantity: 1 });
    const before = await commerce.getCart(demoLike.user);
    const set = await suggestions.suggestDishes(demoLike.user);
    assert.ok(["breakfast", "lunch", "evening", "late night"].includes(set.slot));
    assert.ok(set.dishes.length > 0);
    for (const dish of set.dishes) {
      const full = await commerce.getDish(dish.dish_id);
      assert.ok(full);
      assert.equal(full?.veg_type, "veg");
      assert.equal((full?.allergens ?? []).includes("peanut"), false);
      assert.ok((full?.price ?? 0) <= 400);
      const restaurant = await commerce.getRestaurant(dish.restaurant_id);
      assert.equal(restaurant?.city, "Bengaluru");
      assert.equal(restaurant?.is_open, true);
    }
    const after = await commerce.getCart(demoLike.user);
    assert.deepEqual(
      after.items.map((item) => ({ dish_id: item.dish_id, quantity: item.quantity })),
      before.items.map((item) => ({ dish_id: item.dish_id, quantity: item.quantity })),
    );
  });
});
