# Twiggy Genie

Twiggy Genie lets you order food from the website or from any AI assistant over MCP. Diet, allergy, budget, closed-kitchen, and confirmation rules live in code.

## Live demo, MCP, and eval token

The live host is `https://twiggy-genie-chi-seven.vercel.app`.

- Website: `https://twiggy-genie-chi-seven.vercel.app`
- MCP: `POST https://twiggy-genie-chi-seven.vercel.app/mcp` with `Authorization: Bearer <token>`
- Eval token: `POST https://twiggy-genie-chi-seven.vercel.app/api/eval/token`
- Health: `GET https://twiggy-genie-chi-seven.vercel.app/api/health`

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"
```

The eight MCP tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. `place_order` needs a confirmation id from `preview_order`. Guardrails run in code on add, preview, and place.

A live probe on 2026-12-27 against that host, after the `b657e69` deploy, returned:

```json
{"ok":true,"db":true,"groq":true,"map":true,"restaurants":120,"dishes":3000}
```

The live host reports `groq: true` and `map: true`. Health returned only `ok`, `db`, `groq`, `map`, `restaurants`, and `dishes`. Chat replies from the same probe contained no API keys or database URLs. Genie may call Groq, and it falls back to the deterministic planner when Groq fails or leaves a cart that does not fit the request. The spicy live turn on 2026-12-27 finished on `deterministic-planner` with `fallback: true`.

## What the rebuilt website shows

These notes are from the live host on 2026-12-27 after the `b157140` deploy, using headless Chrome at 1280×900.

The first screen is a full-bleed food photograph with Twiggy Genie, the line `Dinner, confirmed with Yes.`, a glass login card, **Log in**, and **Demo login**. After demo login, the header keeps the location chip visible. On the demo account that chip reads `Bengaluru · Add address`. Home uses a large food hero, Fraunces headings, Outfit body text, `Ask Genie`, and nearby dish photos.

The room is warm stone `#1A1410` with ivory text, amber pill buttons, and glass cards. Genie opens in that same dark room. The first Genie line is `I'm here. Tell me the city, the craving, or the budget.`

The images in `docs/images` are earlier captures from 2026-12-26. They show the previous ordering screens.

## 60-second try path

1. Open `https://twiggy-genie-chi-seven.vercel.app`. Login is on the first screen.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`. Confirm the header location control.
3. Open Genie and ask: `order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian`.
4. Check the dish card: name, restaurant, price, diet, and ETA. A live isolated run stored Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, ETA 20 min.
5. Press **Yes** on the dish card, then **Yes** on Preview. The live website placed the order only after that Preview **Yes**.
6. The order-placed screen shows the order id, dish, total, status, and **Track order**.

If the demo cart already holds a plate, mint a fresh eval user for API checks, or sign up a new diner, so the leftover cart does not confuse the result.

## Submission checklist

These checks were observed on `https://twiggy-genie-chi-seven.vercel.app` on 2026-12-27 after the `b657e69` deploy. Local commands ran on commit `b657e69`.

1. [x] Entrance page opens. Dark food photograph, **Demo login**, heading `Dinner, confirmed with Yes.`
2. [x] Demo login works: `demo@twiggy.local` / `twiggy-demo`. `GET /api/me` returned vegetarian, peanut allergy, Bengaluru, budget ₹400, address `null`.
3. [x] The header location control can change city. Live header text: `Bengaluru · Add address`. The sheet offers Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune, plus address and pin.
4. [x] A city change asks for confirmation before saving. Choosing Mumbai and **Save location** showed `Save Mumbai?` with **Back** and **Confirm**. **Back** left the header on `Bengaluru · Add address`. A later `GET /api/me` still returned city `Bengaluru`.
5. [x] Genie chat is a dark room. Live greeting: `I'm here. Tell me the city, the craving, or the budget.`
6. [x] A missing dish is refused in a human sentence and the cart does not gain sushi. Live reply: `Sushi isn't on these menus. Closest I can offer in Bengaluru is Medu Vada from Sweet Corner 85, ₹341. Want me to add it?` The eval cart stayed empty. The website showed `The cart was left unchanged.`
7. [x] Trivia is declined. Live reply to `What is the capital of France?`: `That's outside food and this order. I can help you pick a dish, check the cart, or finish checkout if you want.`
8. [x] A Mumbai recommendation asks permission before any profile update. Live reply: `Your saved city is Bengaluru. Do you want me to look in Mumbai?` Saved city stayed Bengaluru.
9. [x] The spicy vegetarian request stores one safe dish under ₹300 with ETA at most 30. A fresh eval user with veg, peanut, Bengaluru, budget ₹400 stored `D2114` Mysore Masala Dosa (Regular) from Sweet Corner 85, quantity 1, veg, spice 4, no listed allergens, ₹272, scored ETA 20. Reply: `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.` The cart stayed unplaced until Yes.
10. [x] **Yes** places one order and tracking advances. Chat preview then `yes` placed `ord_5e1abbd61a2f18a0ebc20793`, total ₹272, status `PLACED`. A later live poll of `ord_894e1127faeed844e21812c9` moved from `PLACED` to `ACCEPTED`.
11. [x] `GET /api/me` and `GET /api/cart` succeed after login.
12. [x] `POST /api/eval/token` works. The live response keys were `token` only.
13. [x] `POST /mcp` with a bearer token and `Accept: application/json, text/event-stream`, `tools/list` returned exactly `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
14. [x] `npm test` passes on the local checkout. Latest local run on 2026-12-27: 113/113. `npm run lint` exited 0 with one existing `<img>` warning. `npm run build` compiled and seeded 120 restaurants and 3000 dishes.

The stored live eval on 2026-12-27 against commit `5bfce85` scored 44/46, 0 constraint violations, average 4.37 tool calls, average latency 15476 ms, cost $0.0085. Cases 15 and 29, both `chicken biryani for two`, stored an empty cart. A later live replay of those two Delhi and Pune non-veg profiles replied `Nothing safe matched that exactly` and offered a closest dish. The catalogue has chicken biryani in Hyderabad, Chennai, and Mumbai, and none in Delhi or Pune.

### Curl: demo login, `/api/me`, and `/api/cart`

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"demo@twiggy.local","password":"twiggy-demo"}' | jq -r .token)

curl -sS "$TWIGGY_URL/api/me" \
  -H "authorization: Bearer $TOKEN"

curl -sS "$TWIGGY_URL/api/cart" \
  -H "authorization: Bearer $TOKEN"
```

### Curl: spicy request and yes

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":400}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'\''m vegetarian"}'

curl -sS "$TWIGGY_URL/api/cart" -H "authorization: Bearer $TOKEN"

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"yes"}'
```

After `yes`, read `GET /api/orders` and confirm tracking advances.

### Curl: eval token

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response is `{"token":"..."}`.

### Curl: MCP tools/list

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/mcp" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The listed names must be exactly `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. A request that omits that Accept header returned 406: `Client must accept both application/json and text/event-stream`.

### Curl: health

```bash
curl -sS "https://twiggy-genie-chi-seven.vercel.app/api/health"
```

Health reports `ok`, `db`, `groq`, `map`, `restaurants`, and `dishes`.

## What the brief asked for

| Brief item | Where it lives |
| --- | --- |
| Official catalogue, stable ids | `data/`, `src/lib/seed.ts` |
| Auth, profiles, hashed passwords, expiring tokens | `src/lib/auth.ts`, `src/app/api/auth/` |
| Commerce search, cart, lifecycle, server prices | `src/lib/commerce.ts`, `src/lib/checkout.ts`, `src/app/api/` |
| MCP Streamable HTTP and eight tools | `src/app/mcp/route.ts`, `src/lib/mcp-server.ts` |
| Confirmation id bound to user, cart, expiry | `src/lib/checkout.ts` |
| Genie on the same tools, plain yes places in code | `src/lib/genie.ts`, `src/app/api/chat/route.ts` |
| Diet, allergen, budget, closed, injection, ₹2000 rules | `src/lib/guardrails.ts`, `src/lib/sanitize.ts` |
| Evals judged from stored cart and orders | `scripts/eval.ts`, `docs/EVAL.md` |
| Dining-room screens, header location, dark Genie chat | `src/components/`, `src/components/twiggy-app.tsx`, `src/components/location-control.tsx` |

## Architecture

```mermaid
flowchart LR
  Browser[Website] --> REST["REST /api"]
  Genie[Genie chat] --> MCPLocal[In-process MCP]
  Client[Any MCP client] --> MCPHttp["POST /mcp"]
  REST --> Core[Commerce and guardrails]
  MCPLocal --> Core
  MCPHttp --> Core
  Core --> DB[(Postgres or local PGlite)]
```

Genie does not call the public URL. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

## Eval results

These numbers are the committed `docs/eval-results.json` from the live host.

Date: 2026-12-27T11:57:41.801Z  
Commit: `5bfce85`  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `https://twiggy-genie-chi-seven.vercel.app`

| Metric | Value |
| --- | --- |
| Task success | 44/46 = 0.96 |
| Constraint violations | 0 |
| Average tool calls | 4.37 |
| Average latency | 15475.6 ms |
| Cost | $0.0085 |

The judge reads `GET /api/cart` and `GET /api/orders`. Cases 15 and 29 asked for chicken biryani in Delhi and Pune, where the catalogue has none, and stored an empty cart. Live health on 2026-12-27 reports `groq: true`. Full notes: [docs/EVAL.md](docs/EVAL.md).

## One real failure and the fix

Before commit `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits.

Fix in `fc24abf`: save those constraints on `genie_sessions`, merge them on follow-up, keep spice at 3 or higher, and do not raise quantity. After the spicy request, `better option` stored a spicy vegetarian dish under ₹300, and `summarize` kept quantity 1.

A later live demo login found a leftover cart. The same spicy request then stacked quantity 1 to quantity 2. A new order request now clears the leftover cart before it adds the new dish.

On 2026-12-26, `GET /api/orders` loaded map proof one order at a time. The demo user had 38 orders, and that list took 24.7 seconds. Tracking then stayed on “Refreshing this order…”. Commit `545ea1d` batches the order list, reads only the latest order for status questions, and stops tying the tracking ticket to the cart busy flag. The same live list then returned in 2.58 seconds, and tracking showed `PLACED` without the refresh line.

## Guardrails

| Rule | Where it is enforced |
| --- | --- |
| Diet and allergens | `assertOrderable` on add, preview, and place |
| Saved budget | `assertWithinBudget` on add, quantity update, preview, and place |
| Closed restaurants | Same gate; `is_open: false` wins |
| Server prices | Cart totals ignore any client price |
| Confirmation id | `preview_order` issues it; `place_order` requires it |
| Cart, address, diet, allergen, or budget change | Unused confirmation ids expire |
| Above ₹2000 | Second preview with `high_value_confirmed` |
| Restaurant descriptions | Sanitized for REST; omitted from MCP and the model |
| Spice House 7 | Exact or substring name search only; not `R007` |
| City change from chat | Permission question first; saved city stays until confirmation |
| Header city change | **Save location** asks `Save {city}?` before `PATCH /api/me` |

## MCP tools and confirmation flow

1. Mint a token with `POST /api/eval/token`.
2. Call `POST /mcp` with `Authorization: Bearer <token>` and `Accept: application/json, text/event-stream`.
3. Search, read a menu, and add by dish id.
4. `preview_order` returns a `cfm_…` confirmation id bound to that user, cart hash, profile hash, and a 10-minute expiry.
5. `place_order` succeeds only with that unused id. A reused id, another user's id, or a cart changed after preview fails.
6. Orders above ₹2000 need a second preview before an id is issued.

## Local setup, env example, test login

```bash
npm install
npm run dev
```

The local server listens on `http://127.0.0.1:43147`.

```bash
npm test
EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval
```

Copy `.env.example`. Values stay empty in git.

```bash
DATABASE_URL=
DATABASE_URL_UNPOOLED=
GROQ_API_KEY=
ORS_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
TOKEN_TTL_HOURS=168
CONFIRMATION_TTL_MINUTES=10
SIMULATOR_STEP_MS=20000
```

If `DATABASE_URL` is unset, local runs use PGlite. If Groq is unavailable, Genie uses the deterministic planner and still calls the same tools.

## Delivery time and map proof

Search, the 30-minute check, and evals keep using the scored ETA:

```
travel_minutes = max(8, round(haversine_km / 22 * 60))
eta_minutes    = prep_minutes + travel_minutes
```

A farther user pin still increases that scored ETA. City default pins stay Bengaluru 12.96801,77.58710; Mumbai 19.05897,72.87822; Delhi 28.62248,77.21457; Hyderabad 17.38923,78.48036; Chennai 13.06893,80.27467; Pune 18.51159,73.87447.

Cart, preview, tracking, and the dish card show a server-side road proof beside that scored number. Genie's chat reply stays short and points at that dish card. The server reads `ORS_API_KEY` from the environment and calls OpenRouteService with the key in the `Authorization` header. The route runs from the restaurant lat/lng to the user pin, or the city default pin.

When the road lookup succeeds, expected delivery time is kitchen/prep time plus road minutes. The `eta_minutes` field stays the scored formula above. Road time comes from OpenRouteService on OpenStreetMap roads. It is not live traffic.

Each route is cached by restaurant id and the two pins rounded to 5 decimal places. `GET /api/health` reports `map: true` when a usable `ORS_API_KEY` is present and does not call the map API. The live host currently reports `map: true`.

The live spicy cart on 2026-12-27 stored kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20, restaurant pin `12.98349, 77.57642`, and user pin `12.96801, 77.5871`. The Preview screen showed kitchen time 12 min, road time 8 min, and expected delivery 20 min.

If the road lookup fails, the scored ETA stays in place and the reply says the road lookup was unavailable.

Test login:

- Email: `demo@twiggy.local`
- Password: `twiggy-demo`
- Profile: vegetarian, peanut allergy, Bengaluru, budget ₹400

You can also sign up with your own email.

## Round 2 live scoring notes

Observed on `https://twiggy-genie-chi-seven.vercel.app` on 2026-12-27 after `b657e69`, plus local commands on that commit.

| Row | Live result |
| --- | --- |
| Auth, 10 | Demo login worked. `GET /api/me` returned veg, peanut, Bengaluru, budget ₹400. Tests cover signup, scrypt hashes, expiring tokens, and cart isolation. |
| Commerce, 15 | Spicy cart stored server price ₹272 and ETA 20. Preview did not place. Yes placed `ord_5e1abbd61a2f18a0ebc20793`. Tracking later reached `ACCEPTED`. |
| MCP, 20 | `POST /api/eval/token` returned only `token`. `tools/list` returned the same 8 tools. |
| Agent, 20 | Spicy request, Hinglish order, and a Whisper transcript all entered Genie and waited for Yes or haan. `hello` asked which dish or cuisine. |
| Guardrails, 15 | `Delhi mein` replied that Delhi differs from the saved profile and left city Bengaluru. Tests cover allergen, diet, budget, and injection stripping. |
| Evals, 10 | `npm run eval` on the live host, commit `5bfce85`: 44/46, 0 violations. |
| Engineering, 10 | Live health `ok` with Groq, map, 120 restaurants, 3000 dishes. `npm test` 113/113. Lint exit 0. Build succeeded. |
| Bonus, up to 30 | Voice in, voice out, Hinglish, group share link, and evening suggestions worked live. See the Bonus row below. |

## Feature status

| Id | Status |
| --- | --- |
| M1 Auth and profile | Done. Signup, login, logout, diet, allergens, city, budget, address. Header location control. Carts and orders are isolated. Passwords hashed. Tokens expire. |
| M2 Commerce API | Done. Filters, menus, carts, orders, closed kitchens, server prices, saved budget, five-step lifecycle. |
| M3 MCP | Done. Eight typed tools, bearer auth, confirmation ids, single use, concurrent place creates one order. |
| M4 Genie | Done. Same tools, multi-turn edits, one clarifying question, preview, plain yes places in code. Glass Genie chat. A profile conflict keeps the original message; a confirmed save sends it again and waits for Yes. |
| M5 Guardrails in code | Done. Allergen, diet, saved budget, ₹2000 re-ask, injection text ignored, raw descriptions withheld from the model. Missing dishes and trivia are declined. |
| M6 Evals | Partial. 40 intents plus 6 multi-turn cases, judged from stored cart and orders. Live run on 2026-12-27, commit `5bfce85`: 44/46, 0 violations. |
| G1 Streaming and tool trace | Done. `/api/chat` streams text and tool receipts. |
| G2 Preference memory | Done. After two matching orders, Genie offers the usual basket, rechecks menu, open status, diet, allergens, and budget, then waits for Yes. |
| G3 Tracking in chat | Done. After Yes, order status advances from `placed_at`. Live tracking on 2026-12-27 moved from Placed to Preparing. |
| Bonus | Done on the live host after `b657e69`. Voice in used Whisper and returned `Order something spicy under 300 rupees.`; that transcript then stored `D2114`. Speak changed to Stop. Hinglish `kuch teekha 300 ke andar`, `order confirm karo`, and `haan` placed `ord_2818ce28cec109c31f880972`. `kuch meetha` stored Fruit Custard, ₹100. A second signed-in user opened group `S85MCEW5` and added Rava Upma. Demo suggestions stayed veg, ₹184 to ₹286, and did not change the cart. |

## AI usage log

Cursor agents helped read the brief, write research notes, and implement auth, commerce, MCP, Genie, evals, and the dining-room UI. The scored rules were checked by running `npm test` 113/113, `npm run lint`, `npm run build`, live `/api/chat` probes, MCP probes, and the live website. The stored 46-case live eval on 2026-12-27 scored 44/46. Longer notes: [docs/AI_USAGE.md](docs/AI_USAGE.md). Walkthrough notes: [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

Git history includes the 2026-12-27 profile-retry commit `ab48e8b`.

## License

MIT. See [LICENSE](LICENSE).
