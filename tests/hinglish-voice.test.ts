import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

process.env.PGLITE_DATA_DIR = path.join(process.cwd(), ".pglite-hinglish-voice-test");
delete process.env.DATABASE_URL;
delete process.env.GROQ_API_KEY;
delete process.env.ORS_API_KEY;

const dataDir = process.env.PGLITE_DATA_DIR;

const REQUIRED_PHRASES = [
  "kuch meetha",
  "kuch teekha",
  "150 ke andar",
  "Jain khana",
  "bina peanut",
  "Delhi mein",
  "cart dikhao",
  "order confirm karo",
  "haan",
] as const;

describe("Hinglish and voice", { timeout: 120000 }, () => {
  let db: typeof import("../src/lib/db");
  let hinglish: typeof import("../src/lib/hinglish");
  let policy: typeof import("../src/lib/genie-policy");

  before(async () => {
    rmSync(dataDir, { recursive: true, force: true });
    db = await import("../src/lib/db");
    hinglish = await import("../src/lib/hinglish");
    policy = await import("../src/lib/genie-policy");
    await db.ensureReady();
  });

  after(async () => {
    await db.closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  test("looksHinglish detects the required phrases", () => {
    for (const phrase of REQUIRED_PHRASES) {
      assert.equal(hinglish.looksHinglish(phrase), true, phrase);
    }
    assert.equal(hinglish.looksHinglish("haan"), true);
    assert.equal(hinglish.looksHinglish("teekha"), true);
    assert.equal(hinglish.looksHinglish("jain"), true);
    assert.equal(hinglish.looksHinglish("peanut"), true);
    assert.equal(hinglish.looksHinglish("delhi"), true);
    assert.equal(hinglish.looksHinglish("cart dikhao"), true);
    assert.equal(hinglish.looksHinglish("confirm karo"), true);
  });

  test("expandHinglish maps required phrases into planner language", () => {
    assert.match(hinglish.expandHinglish("kuch meetha"), /sweet|dessert/i);
    assert.match(hinglish.expandHinglish("kuch teekha"), /spicy/i);
    assert.match(hinglish.expandHinglish("150 ke andar"), /under 150/i);
    assert.match(hinglish.expandHinglish("Jain khana"), /jain food/i);
    assert.match(hinglish.expandHinglish("bina peanut"), /no peanut|without peanut/i);
    assert.match(hinglish.expandHinglish("Delhi mein"), /delhi/i);
    assert.match(hinglish.expandHinglish("cart dikhao"), /show my cart/i);
    assert.match(hinglish.expandHinglish("order confirm karo"), /preview the order/i);
    assert.equal(hinglish.expandHinglish("haan").toLowerCase(), "haan");
  });

  test("haan stays a plain yes after normalize", () => {
    assert.equal(policy.normalizeMessage("haan").toLowerCase(), "haan");
    assert.equal(policy.isPlainYes("haan"), true);
    assert.equal(policy.isPlainYes("Haan!"), true);
    assert.equal(policy.isPlainYes("order confirm karo"), false);
    assert.equal(hinglish.wantsPreviewConfirm("order confirm karo"), true);
    assert.equal(policy.isStatusQuestion("cart dikhao"), true);
  });

  test("expanded Hinglish still hits diet, allergen, budget, and city parsers", () => {
    const user = {
      id: "usr_hinglish",
      email: "demo@twiggy.local",
      name: "Demo",
      address: null,
      city: "Bengaluru",
      lat: null,
      lng: null,
      diet: "veg" as const,
      allergens: [] as string[],
      budget: 400,
    };
    const dessert = policy.parseRequest("kuch meetha 150 ke andar", user);
    assert.equal(dessert.cuisine, "Desserts");
    assert.equal(dessert.maxPrice, 150);
    assert.equal(dessert.statedPrice, true);

    const spicy = policy.parseRequest("kuch teekha", user);
    assert.equal(spicy.spiceMin, 3);

    const jain = policy.parseRequest("Jain khana", user);
    assert.equal(jain.requestedDiet, "jain");
    assert.ok(policy.profileHandoff(jain, user));

    const peanut = policy.parseRequest("bina peanut", user);
    assert.deepEqual(peanut.requestedAllergens, ["peanut"]);

    const delhi = policy.parseRequest("Delhi mein", user);
    assert.equal(delhi.requestedCity, "Delhi");
    const handoff = policy.profileHandoff(delhi, user);
    assert.ok(handoff);
    assert.equal(handoff?.prompt.requested.city, "Delhi");
    assert.equal(user.city, "Bengaluru");
  });

  test("transcribe route rejects missing auth", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../src/app/api/voice/transcribe/route.ts", import.meta.url), "utf8");
    assert.match(source, /requireUser/);
    assert.match(source, /handleRoute/);
    assert.match(source, /whisper-large-v3-turbo|transcribeAudio/);
    assert.doesNotMatch(source, /GROQ_API_KEY\s*[:=]/);
    assert.equal(source.includes("json({ text, key"), false);

    const auth = await import("../src/lib/auth");
    const request = new Request("http://127.0.0.1/api/voice/transcribe", { method: "POST" });
    await assert.rejects(() => auth.requireUser(request), /Authentication required/);
    try {
      await auth.requireUser(request);
      assert.fail("missing auth should not reach Whisper");
    } catch (error) {
      const err = error as { status?: number; code?: string; message?: string };
      assert.equal(err.status, 401);
      assert.equal(err.code, "unauthorized");
      assert.match(String(err.message ?? ""), /authentication required/i);
      assert.doesNotMatch(JSON.stringify(err), /gsk_|GROQ_API_KEY/);
    }
  });
});
