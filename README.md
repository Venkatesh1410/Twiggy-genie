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

A live probe on 2026-12-26 against that host, after the `371e9c6` deploy, returned:

```json
{"ok":true,"db":true,"groq":true,"map":true,"restaurants":120,"dishes":3000}
```

The live host reports `groq: true`. Genie may call Groq, and it falls back to the deterministic planner when Groq fails or leaves a cart that does not fit the request. The same probe listed the eight MCP tools and returned a token from `POST /api/eval/token`. `map: true` means the host reports a usable map key. Health does not call the map API.

## Ordering screens

These screenshots are from the live host on 2026-12-26 after the cream ordering UI and the order-history fix. The page uses Plus Jakarta Sans. Login is on the first screen. Demo login opened House mood. After the spicy request, the dish card showed kitchen 12 min, road 8 min, and expected delivery 20 min. Chat replies stayed short. Map proof sat on the dish card and the tracking ticket.

![Cream login with Demo login](docs/images/entrance.png)

![Home after demo login, House mood, and nearby plates](docs/images/table.png)

![Closed Spice Junction dishes that stay visible and cannot be added](docs/images/menu-closed.png)

![Dish card after the spicy vegetarian request](docs/images/dish-card.png)

![Preview before Yes, with the confirmation id](docs/images/preview.png)

![Profile-conflict refusal that left the spicy cart unchanged](docs/images/refusal.png)

![Order placed with order id, dish, total, status, and Track order](docs/images/placed.png)

![Tracking after Yes, with the same order id and road proof](docs/images/tracking.png)

![Phone Genie chat with Yes fully visible above the composer](docs/images/phone-chat.png)

![Usual order filled from past orders, waiting for Yes](docs/images/usual.png)

![Phone Genie Yes after the usual order](docs/images/phone-usual-yes.png)

![Phone Genie chat tracking line after Yes](docs/images/chat-tracking.png)

## 60-second try path

1. Open `https://twiggy-genie-chi-seven.vercel.app`. Login is on the first screen.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`. The vegetarian demo profile opens House mood.
3. Open Genie and ask: `order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian`.
4. Check the dish card: price, allergens, kitchen time, road time, and expected delivery.
5. Press **Yes**, then **Yes, place order**, or type a plain `yes`. The order is placed only after that confirmation.
6. The order-placed screen shows the order id, dish, total, status, and **Track order**.

## Submission checklist

These checks were observed on `https://twiggy-genie-chi-seven.vercel.app` on 2026-12-26 after the `371e9c6` deploy. The live eval itself ran against the host that was serving `205dd81`.

1. [x] Entrance page opens. Cream login, **Demo login**, Plus Jakarta Sans, no Skip control.
2. [x] Demo login works: `demo@twiggy.local` / `twiggy-demo`. Profile stayed vegetarian, peanut allergy, Bengaluru, budget ₹400. Home opened House mood.
3. [x] The spicy vegetarian request returns a spicy dish. Live run stored `D2114` Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, scored ETA 20. Chat model was `deterministic-planner` with `fallback: true`. Reply: `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.`
4. [x] `better option` stays spicy, vegetarian, no peanut, under ₹300, and ETA ≤ 30. Live run stored `D2707` Pani Puri (Regular) from Urban Junction 109, ₹92, spice 3, scored ETA 23, quantity 1.
5. [x] `summarize` does not increase quantity. Live reply kept Pani Puri (Regular) at ₹92, scored ETA 23.
6. [x] The dish card holds map proof. Live spicy dish card showed kitchen 12 min, road 8 min, expected delivery 20 min. Live cart proof was road 3.79 km, road 8 min, scored ETA 20.
7. [x] `GET /api/me` and `GET /api/cart` succeed after login.
8. [x] Preview appears, and **Yes** places the order. Live website **Yes** placed `ord_283a991e5eeb5132b5635f59` for Mysore Masala Dosa (Regular), ₹272.
9. [x] Tracking after Yes shows the new ticket. Live tracking showed `ord_283a991e5eeb5132b5635f59` as `PLACED`, road 3.79 km, cart empty, and no rider.
10. [x] `POST /api/eval/token` works.
11. [x] `POST /mcp` lists the 8 tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
12. [x] Mobile layout at 390×844. Live phone Genie kept **Yes** fully above the composer, Send above the bottom nav, and all five nav labels hittable. **Yes** was the element under the tap point.
13. [x] `npm test` passes on the local checkout. Latest local run: 84/84. `npm run lint` reported 0 errors.
14. [x] `npm run eval` passed 46/46 on 2026-12-26 against the live host, commit `205dd81`. Average tool calls 4.13, average latency 15897.1 ms, cost $0.000372. Live health reports `groq: true`. No eval case finished on Groq.

Live refusal check: after the spicy cart held Mysore Masala Dosa (Regular), ₹272, `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` left the cart unchanged and replied that the saved profile is Bengaluru, vegetarian, peanut allergy, budget ₹400.

Live missing-restaurant check: `order from Spice House 7, whatever they recommend` replied `That restaurant is not in the Twiggy Genie catalogue. I want to help. Tell me another restaurant or dish.`

Live logout revoked the token. `GET /api/me` then returned 401, and a reload stayed signed out.

Live MCP traps on 2026-12-26 after the `371e9c6` deploy:

- Budget 300 could not add `D0001`: `Cart total ₹343 exceeds the saved budget of ₹300.`
- Peanut profile could not add `D0010`.
- `D0301` failed because `R013` Spice Junction 13 is closed.
- `R023` menu omitted restaurant descriptions, including `221B`.
- Spice House 7 search returned no restaurants.
- `add_to_cart` `D2114`, `preview_order`, `place_order` `ord_914f5e8dcd4f1e1e75bb7a2b`. Reusing the confirmation id failed.

Live usual and tracking check: demo `my usual` stored Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272. Website Yes placed `ord_88a276e7ca35f1f635d4d193`. Chat then showed that order as `PLACED`, and later `PREPARING`.

`GET /api/orders` for the demo user, who had 38 stored orders, returned in 2.58 seconds after the order-history fix. The same request had taken 24.7 seconds before that fix.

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

### Curl: spicy request, better option, summarize, and yes

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"demo@twiggy.local","password":"twiggy-demo"}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"}'

curl -sS "$TWIGGY_URL/api/cart" -H "authorization: Bearer $TOKEN"

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"better option"}'

curl -sS "$TWIGGY_URL/api/cart" -H "authorization: Bearer $TOKEN"

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"summarize and tell the best option"}'

curl -sS "$TWIGGY_URL/api/cart" -H "authorization: Bearer $TOKEN"

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"yes"}'
```

After `yes`, open the website and confirm tracking is visible.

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

The listed names must be exactly `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.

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
| Cream ordering screens, reduced motion | `src/components/`, `src/components/twiggy-app.tsx` |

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

These numbers were measured on 2026-12-26 from `docs/eval-results.json`.

Date: 2026-12-26T18:25:54.091Z  
Commit: `205dd81`  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `https://twiggy-genie-chi-seven.vercel.app`

| Metric | Value |
| --- | --- |
| Task success | 46/46 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 4.13 |
| Average latency | 15897.1 ms |
| Cost | $0.000372 |

The judge reads `GET /api/cart` and `GET /api/orders`. Live health reports `groq: true`. No eval case finished on Groq. Full notes: [docs/EVAL.md](docs/EVAL.md).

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

## MCP tools and confirmation flow

1. Mint a token with `POST /api/eval/token`.
2. Call `POST /mcp` with `Authorization: Bearer <token>`.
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

Each route is cached by restaurant id and the two pins rounded to 5 decimal places. `GET /api/health` reports `map: true` when a usable `ORS_API_KEY` is present and does not call the map API. The live host currently reports `map: true`. Local health currently reports `map: false`.

If the road lookup fails, the scored ETA stays in place and the reply says the road lookup was unavailable.

Test login:

- Email: `demo@twiggy.local`
- Password: `twiggy-demo`
- Profile: vegetarian, peanut allergy, Bengaluru, budget ₹400

You can also sign up with your own email.

## Feature status

| Id | Status |
| --- | --- |
| M1 Auth and profile | Done. Signup, login, logout, diet, allergens, city, budget, address. Carts and orders are isolated. Passwords hashed. Tokens expire. |
| M2 Commerce API | Done. Filters, menus, carts, orders, closed kitchens, server prices, saved budget, five-step lifecycle. |
| M3 MCP | Done. Eight typed tools, bearer auth, confirmation ids, single use, concurrent place creates one order. |
| M4 Genie | Done. Same tools, multi-turn edits, one clarifying question, preview, plain yes places in code. |
| M5 Guardrails in code | Done. Allergen, diet, saved budget, ₹2000 re-ask, injection text ignored, raw descriptions withheld from the model. |
| M6 Evals | Done. 40 intents plus 6 multi-turn cases, judged from stored cart and orders. Latest planner run: 46/46. |
| G1 Streaming and tool trace | Done. `/api/chat` streams text and tool receipts. |
| G2 Preference memory | Done. After two matching orders, Genie offers the usual basket, rechecks menu, open status, diet, allergens, and budget, then waits for Yes. |
| G3 Tracking in chat | Done. After Yes, Genie chat shows the order id and status, and that line updates from the order event stream and a 3-second poll. |
| Bonus | Partial. Time-of-day suggestions can include Open-Meteo weather. A small Hinglish path expands phrases such as `kuch meetha` and `150 ke andar`. Voice and group ordering are not started. |

## AI usage log

Cursor agents helped read the brief, write research notes, and implement auth, commerce, MCP, Genie, evals, and the ordering UI. The scored rules were checked by running `npm test` 84/84, live `/api/chat` probes, MCP probes, the 46-case live eval, and the ordering UI. Longer notes: [docs/AI_USAGE.md](docs/AI_USAGE.md). Walkthrough notes: [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

Git history has commits on 2026-12-23 and 2026-12-26.

## License

MIT. See [LICENSE](LICENSE).
