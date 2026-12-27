import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-map-test");
process.env.SIMULATOR_STEP_MS = "40";
process.env.CONFIRMATION_TTL_MINUTES = "10";
delete process.env.DATABASE_URL;
delete process.env.GROQ_API_KEY;
delete process.env.ORS_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

describe("Twiggy map proof", { timeout: 120000 }, () => {
  let db: typeof import("../src/lib/db");
  let auth: typeof import("../src/lib/auth");
  let commerce: typeof import("../src/lib/commerce");
  let checkout: typeof import("../src/lib/checkout");
  let genie: typeof import("../src/lib/genie");
  let eta: typeof import("../src/lib/eta");
  let mapProof: typeof import("../src/lib/map-proof");

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    auth = await import("../src/lib/auth");
    commerce = await import("../src/lib/commerce");
    checkout = await import("../src/lib/checkout");
    genie = await import("../src/lib/genie");
    eta = await import("../src/lib/eta");
    mapProof = await import("../src/lib/map-proof");
    await db.ensureReady();
  });

  after(async () => {
    mapProof.setMapProofFetch(null);
    mapProof.clearMapProofCache();
    delete process.env.ORS_API_KEY;
    await db.closeDb();
  });

  test("scored ETA formula is unchanged and a farther pin still increases ETA", async () => {
    const restaurant = { lat: 12.9716, lng: 77.5946 };
    const near = { lat: 12.96801, lng: 77.5871 };
    const far = { lat: 13.2, lng: 77.9 };
    const prep = 12;
    const nearKm = eta.haversineKm(restaurant.lat, restaurant.lng, near.lat, near.lng);
    const farKm = eta.haversineKm(restaurant.lat, restaurant.lng, far.lat, far.lng);
    const nearTravel = Math.max(8, Math.round((nearKm / 22) * 60));
    const farTravel = Math.max(8, Math.round((farKm / 22) * 60));

    assert.equal(eta.travelMinutes(nearKm), nearTravel);
    assert.equal(eta.etaMinutes(restaurant, near, prep), prep + nearTravel);
    assert.equal(eta.etaMinutes(restaurant, far, prep), prep + farTravel);
    assert.ok(farKm > nearKm);
    assert.ok((eta.etaMinutes(restaurant, far, prep) ?? 0) > (eta.etaMinutes(restaurant, near, prep) ?? 0));
    assert.deepEqual(eta.CITY_PINS.Bengaluru, { lat: 12.96801, lng: 77.5871 });
    assert.deepEqual(eta.CITY_PINS.Mumbai, { lat: 19.05897, lng: 72.87822 });
    assert.deepEqual(eta.CITY_PINS.Delhi, { lat: 28.62248, lng: 77.21457 });
    assert.deepEqual(eta.CITY_PINS.Hyderabad, { lat: 17.38923, lng: 78.48036 });
    assert.deepEqual(eta.CITY_PINS.Chennai, { lat: 13.06893, lng: 80.27467 });
    assert.deepEqual(eta.CITY_PINS.Pune, { lat: 18.51159, lng: 73.87447 });
  });

  test("map proof is cached for the same restaurant and pins", async () => {
    process.env.ORS_API_KEY = "test-ors-key";
    mapProof.clearMapProofCache();
    let calls = 0;
    mapProof.setMapProofFetch(async (input, init) => {
      calls += 1;
      const url = String(input);
      assert.equal(url, "https://api.heigit.org/openrouteservice/v2/directions/driving-car");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "test-ors-key");
      assert.equal(url.includes("test-ors-key"), false);
      const body = JSON.parse(String(init?.body ?? "{}")) as { coordinates?: number[][] };
      assert.deepEqual(body.coordinates?.[0], [77.5946, 12.9716]);
      return new Response(
        JSON.stringify({ routes: [{ summary: { distance: 3420, duration: 540 } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const input = {
      restaurantId: "R001",
      restaurantPin: { lat: 12.9716, lng: 77.5946 },
      userPin: { lat: 12.96801, lng: 77.5871 },
      prepMinutes: 12,
      scoredEtaMinutes: 20,
    };
    const first = await mapProof.getMapProof(input);
    const second = await mapProof.getMapProof({
      ...input,
      restaurantPin: { lat: 12.9716004, lng: 77.5946004 },
      userPin: { lat: 12.9680102, lng: 77.5871002 },
    });
    assert.equal(calls, 1);
    assert.equal(first?.road_lookup_available, true);
    assert.equal(first?.road_km, 3.42);
    assert.equal(first?.road_minutes, 9);
    assert.equal(first?.expected_delivery_minutes, 21);
    assert.equal(first?.scored_eta_minutes, 20);
    assert.equal(second?.road_km, first?.road_km);
    assert.equal(second?.road_minutes, first?.road_minutes);
    assert.equal(second?.restaurant_id, first?.restaurant_id);
    assert.match(first?.osm_proof_url ?? "", /openstreetmap\.org\/directions/);
    mapProof.setMapProofFetch(null);
    delete process.env.ORS_API_KEY;
    mapProof.clearMapProofCache();
  });

  test("one order reuses cached map proof across cart, preview, place, and track", async () => {
    process.env.ORS_API_KEY = "test-ors-key";
    mapProof.clearMapProofCache();
    let calls = 0;
    mapProof.setMapProofFetch(async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ routes: [{ summary: { distance: 3420, duration: 540 } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const user = (
      await auth.createEvalUser({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      })
    ).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const cart = await commerce.getCart(user);
    const preview = await checkout.previewOrder(user);
    const placed = await checkout.placeOrder(user, { confirmation_id: preview.confirmation_id });
    const tracked = await commerce.viewOrder(user, placed.order.id);
    assert.equal(calls, 1);
    assert.equal(cart.map_proof?.road_km, 3.42);
    assert.equal(preview.map_proof?.road_km, cart.map_proof?.road_km);
    assert.equal(placed.order.map_proof?.road_km, cart.map_proof?.road_km);
    assert.equal(tracked.map_proof?.road_km, cart.map_proof?.road_km);
    assert.equal(cart.map_proof?.scored_eta_minutes, cart.eta_minutes);
    assert.equal(placed.order.eta_minutes, cart.eta_minutes);

    mapProof.setMapProofFetch(null);
    delete process.env.ORS_API_KEY;
    mapProof.clearMapProofCache();
  });

  test("missing key or failed map call keeps scored ETA and reports road lookup unavailable", async () => {
    delete process.env.ORS_API_KEY;
    mapProof.clearMapProofCache();
    let calls = 0;
    mapProof.setMapProofFetch(async () => {
      calls += 1;
      throw new Error("map should not be called without a key");
    });

    const user = (
      await auth.createEvalUser({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      })
    ).user;
    await commerce.addToCart(user, { dish_id: "D0001" });
    const missing = await commerce.getCart(user);
    assert.equal(calls, 0);
    assert.ok(missing.eta_minutes != null);
    assert.equal(missing.map_proof?.road_lookup_available, false);
    assert.equal(missing.map_proof?.scored_eta_minutes, missing.eta_minutes);
    assert.equal(missing.map_proof?.expected_delivery_minutes, missing.eta_minutes);
    assert.equal(missing.map_proof?.road_km, null);

    process.env.ORS_API_KEY = "test-ors-key";
    mapProof.setMapProofFetch(async () => {
      calls += 1;
      return new Response("nope", { status: 503 });
    });
    const failed = await commerce.getCart(user);
    assert.ok(calls >= 1);
    assert.equal(failed.eta_minutes, missing.eta_minutes);
    assert.equal(failed.map_proof?.road_lookup_available, false);
    assert.equal(failed.map_proof?.scored_eta_minutes, failed.eta_minutes);
    assert.equal(failed.map_proof?.expected_delivery_minutes, failed.eta_minutes);
    const failedAgain = await commerce.getCart(user);
    const failedPreview = await checkout.previewOrder(user);
    assert.equal(calls, 1);
    assert.equal(failedAgain.map_proof?.road_lookup_available, false);
    assert.equal(failedPreview.map_proof?.road_lookup_available, false);
    assert.equal(failedPreview.eta_minutes, failed.eta_minutes);

    const turn = await genie.runGenieTurn({
      user,
      message: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    });
    assert.match(turn.text, /scored ETA/i);
    assert.doesNotMatch(turn.text, /OpenRouteService|Road lookup was unavailable|Kitchen \d+ min/);
    const cart = await commerce.getCart(user);
    assert.equal(cart.map_proof?.road_lookup_available, false);
    assert.equal(cart.map_proof?.scored_eta_minutes, cart.eta_minutes);
    assert.ok((cart.eta_minutes ?? 99) <= 30);

    mapProof.setMapProofFetch(null);
    delete process.env.ORS_API_KEY;
    mapProof.clearMapProofCache();
  });

  test("city change without a pin moves map proof to the new city default", async () => {
    const created = await auth.createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      lat: 12.96801,
      lng: 77.5871,
      budget: 500,
    });
    await commerce.addToCart(created.user, { dish_id: "D0001" });
    const before = await commerce.getCart(created.user);
    assert.equal(before.map_proof?.user_pin.lat, 12.96801);
    assert.equal(before.map_proof?.user_pin.lng, 77.5871);

    await auth.updateProfile(created.user.id, { city: "Mumbai" });
    const after = await commerce.getCart(created.user);
    assert.equal(after.map_proof?.user_pin.lat, eta.CITY_PINS.Mumbai.lat);
    assert.equal(after.map_proof?.user_pin.lng, eta.CITY_PINS.Mumbai.lng);
    assert.ok((after.eta_minutes ?? 0) > (before.eta_minutes ?? 0));
    assert.equal(after.map_proof?.scored_eta_minutes, after.eta_minutes);
  });

  test("proof fields match across cart, preview, and Genie data", async () => {
    process.env.ORS_API_KEY = "test-ors-key";
    mapProof.clearMapProofCache();
    mapProof.setMapProofFetch(async () => {
      return new Response(
        JSON.stringify({ routes: [{ summary: { distance: 4100, duration: 600 } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const user = (
      await auth.createEvalUser({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 400,
      })
    ).user;
    const turn = await genie.runGenieTurn({
      user,
      message: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    });
    const cart = await commerce.getCart(user);
    const preview = await checkout.previewOrder(user);
    assert.ok(cart.map_proof);
    assert.ok(preview.map_proof);
    assert.equal(cart.eta_minutes, cart.map_proof?.scored_eta_minutes);
    assert.equal(preview.eta_minutes, preview.map_proof?.scored_eta_minutes);
    assert.equal(cart.map_proof?.restaurant_id, preview.map_proof?.restaurant_id);
    assert.deepEqual(cart.map_proof?.restaurant_pin, preview.map_proof?.restaurant_pin);
    assert.deepEqual(cart.map_proof?.user_pin, preview.map_proof?.user_pin);
    assert.equal(cart.map_proof?.road_km, preview.map_proof?.road_km);
    assert.equal(cart.map_proof?.road_minutes, preview.map_proof?.road_minutes);
    assert.equal(cart.map_proof?.prep_minutes, preview.map_proof?.prep_minutes);
    assert.equal(cart.map_proof?.scored_eta_minutes, preview.map_proof?.scored_eta_minutes);
    assert.equal(cart.map_proof?.expected_delivery_minutes, preview.map_proof?.expected_delivery_minutes);
    assert.equal(cart.map_proof?.road_km, 4.1);
    assert.equal(cart.map_proof?.road_minutes, 10);
    assert.equal(
      cart.map_proof?.expected_delivery_minutes,
      (cart.map_proof?.prep_minutes ?? 0) + 10,
    );
    assert.match(turn.text, new RegExp(`scored ETA ${cart.map_proof?.scored_eta_minutes} min`, "i"));
    assert.doesNotMatch(turn.text, /OpenRouteService|Road 4\.1 km|Kitchen \d+ min/);
    assert.ok((cart.eta_minutes ?? 99) <= 30);

    mapProof.setMapProofFetch(null);
    delete process.env.ORS_API_KEY;
    mapProof.clearMapProofCache();
  });
});
