const BASE = (process.env.LIVE_BASE_URL ?? "http://127.0.0.1:43147").replace(/\/$/, "");
const TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
];

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function request(path, { method = "GET", token, body, headers = {} } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "Sec-Fetch-Site": "same-origin",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { response, text };
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function chat(token, message) {
  const { response, text } = await request("/api/chat", {
    method: "POST",
    token,
    body: { message },
  });
  if (!response.ok) throw new Error(`chat ${response.status}: ${text.slice(0, 180)}`);
  let reply = "";
  let searches = 0;
  let menus = 0;
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    const event = parseJson(payload);
    if (!event) continue;
    if (event.type === "text") reply += event.text ?? "";
    if (event.type === "done" && event.text) reply = event.text;
    if (event.type === "tool_call" && event.name === "search_restaurants") searches += 1;
    if (event.type === "tool_call" && event.name === "get_menu") menus += 1;
  }
  return { reply, searches, menus };
}

function cartItems(body) {
  return body?.cart?.items ?? body?.items ?? [];
}

async function main() {
  const street = await fetch(`${BASE}/`);
  const streetHtml = await street.text();
  record("street page opens", street.ok && /Twiggy Genie/.test(streetHtml), `status ${street.status}`);

  const login = await request("/api/auth/login", {
    method: "POST",
    body: { email: "demo@twiggy.local", password: "twiggy-demo" },
  });
  const loginBody = parseJson(login.text);
  const token = loginBody?.token;
  record("demo login", login.response.ok && Boolean(token), `status ${login.response.status}`);
  if (!token) {
    console.log(JSON.stringify({ base: BASE, results }, null, 2));
    process.exit(1);
  }

  const me = await request("/api/me", { token });
  const cart = await request("/api/cart", { token });
  record("/api/me", me.response.ok, `status ${me.response.status}`);
  record("/api/cart", cart.response.ok, `status ${cart.response.status}`);

  const isolated = await request("/api/eval/token", {
    method: "POST",
    body: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 },
  });
  const isolatedToken = parseJson(isolated.text)?.token;
  if (!isolatedToken) {
    record("isolated conversation user", false, `status ${isolated.response.status}`);
    console.log(JSON.stringify({ base: BASE, results }, null, 2));
    process.exit(1);
  }
  const chatToken = isolatedToken;

  const turns = [
    "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    "tell me a better option",
    "these messages look too big....summarize and tell the best option",
  ];
  const replies = [];
  for (const [index, message] of turns.entries()) {
    const turn = await chat(chatToken, message);
    replies.push(turn.reply);
    const liveCart = parseJson((await request("/api/cart", { token: chatToken })).text);
    const items = cartItems(liveCart);
    const item = items[0];
    const sentences = turn.reply.split(/(?<=\.)\s+/).filter(Boolean);
    if (index === 0) {
      record(
        "spicy vegetarian request",
        items.length === 1 &&
          item?.quantity === 1 &&
          Number(item?.line_total ?? item?.unit_price) <= 300 &&
          /spicy/i.test(turn.reply) &&
          /vegetarian/i.test(turn.reply) &&
          turn.searches <= 1 &&
          turn.menus <= 3,
        `${turn.reply} | cart ${JSON.stringify(items)}`,
      );
    } else if (index === 1) {
      record(
        "better option keeps limits",
        items.length === 1 &&
          item?.quantity === 1 &&
          Number(liveCart?.cart?.total ?? liveCart?.total ?? item?.line_total) <= 300 &&
          /spicy/i.test(turn.reply) &&
          !/rasmalai|dessert/i.test(turn.reply) &&
          turn.menus <= 3,
        `${turn.reply} | cart ${JSON.stringify(items)}`,
      );
    } else {
      record(
        "summary stays short and quantity 1",
        items.length === 1 && item?.quantity === 1 && sentences.length >= 2 && sentences.length <= 3,
        `${turn.reply} | sentences ${sentences.length} | cart ${JSON.stringify(items)}`,
      );
    }
  }

  const yes = await chat(chatToken, "yes");
  replies.push(yes.reply);
  const ordersBody = parseJson((await request("/api/orders", { token: chatToken })).text);
  const orders = ordersBody?.orders ?? [];
  const latest = orders[0];
  record("plain yes places one order", /placed/i.test(yes.reply) && orders.length === 1, yes.reply);
  record(
    "tracking status visible",
    Boolean(latest?.status),
    latest ? `${latest.id} ${latest.status}` : "no order",
  );

  const evalToken = await request("/api/eval/token", {
    method: "POST",
    body: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
  });
  const evalBody = parseJson(evalToken.text);
  record("eval token", evalToken.response.ok && Boolean(evalBody?.token), `status ${evalToken.response.status}`);

  const mcpToken = evalBody?.token ?? token;
  const mcpHeaders = {
    accept: "application/json, text/event-stream",
  };
  await request("/mcp", {
    method: "POST",
    token: mcpToken,
    headers: mcpHeaders,
    body: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "live-check", version: "0.0.1" },
      },
    },
  });
  const listed = await request("/mcp", {
    method: "POST",
    token: mcpToken,
    headers: mcpHeaders,
    body: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  });
  const listedText = listed.text;
  const missing = TOOLS.filter((name) => !listedText.includes(name));
  record("mcp lists 8 tools", listed.response.ok && missing.length === 0, missing.join(",") || "all 8 present");

  console.log("REPLIES");
  for (const reply of replies) console.log(reply);
  const failed = results.filter((item) => !item.ok);
  console.log(JSON.stringify({ base: BASE, passed: results.length - failed.length, failed: failed.length }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
