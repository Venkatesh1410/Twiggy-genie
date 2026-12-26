# Twiggy Genie

Twiggy Genie lets you order food from the website or from any AI assistant over MCP, with diet, allergy, and confirmation rules in code.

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

A live probe on 2026-12-26 against that host returned:

```json
{"ok":true,"db":true,"groq":false,"map":true,"restaurants":120,"dishes":3000}
```

The live host currently reports `groq: false`, so live Genie uses the deterministic planner. The same probe listed the eight MCP tools and returned a token from `POST /api/eval/token`. `map: true` means the host reports a usable map key. Health does not call the map API.

A live MCP run on the demo profile (`Bengaluru`, vegetarian, peanut allergy, budget `400`) called all eight tools: `search_restaurants` returned 18 Bengaluru kitchens, `get_menu` `R001` returned 25 dishes, `add_to_cart` stored `D0001` Mysore Masala Dosa at the server price ₹343, `view_cart` kept that cart, `preview_order` issued a `cfm_` id, `place_order` created `ord_05f28af61dd14215e032f27f` as `PLACED`, `track_order` returned `PLACED`, and `cancel_order` returned `CANCELLED`.

## Dining room, table, dish card, refusal, and tracking

These screenshots are from the live host `https://twiggy-genie-chi-seven.vercel.app` on 2026-12-26, captured with headless Chrome. The dining room is cream, charcoal, and brass. Live health reported `map: true`. After the spicy request, the dish card showed road `3.79` km and `8` min beside scored ETA `20`. Chat replies stayed short. Map proof sat on the dish card.

![Cream, charcoal, and brass entrance with login still available](docs/images/entrance.png)

![New table with Genie chat, table figure, and an empty cart](docs/images/table.png)

![Dish card and preview with map proof beside the scored ETA](docs/images/dish-card.png)

![Profile-conflict refusal that left the spicy cart unchanged](docs/images/refusal.png)

![Tracking after Yes, with the dish card and map proof](docs/images/tracking.png)

## 60-second try path

1. Open `https://twiggy-genie-chi-seven.vercel.app`. The dusk entrance and login card are on the first screen.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`, then swipe up, press **Enter Twiggy**, or **Skip animation**.
3. Ask Genie for a dish, or use Menu fallback.
4. Check the dish card: price, allergens, scored ETA, map proof, and total.
5. Press **Yes**, or type a plain `yes`. The order is placed only after that confirmation.
6. Tracking appears after Yes, with the new order id and the dish card.

## Submission checklist

Run these checks on `https://twiggy-genie-chi-seven.vercel.app`. Mark each one only after it is observed on that live host.

1. [x] Entrance page opens at `https://twiggy-genie-chi-seven.vercel.app`. Observed 2026-12-26: cream, charcoal, and brass dining-room entrance with the login card.
2. [x] Demo login works: `demo@twiggy.local` / `twiggy-demo`. Observed on the live API and on the live website.
3. [x] The spicy vegetarian request returns a spicy dish. Use: `order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian`. Live run stored `D2114` Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, scored ETA 20. Chat model was `deterministic-planner`. API reply: `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.`
4. [x] `better option` stays spicy, vegetarian, no peanut, under ₹300, and ETA ≤ 30. Live run after `spicy vegetarian under 300 and 30 minutes` stored `D1815` Kadai Paneer (Regular) from Tadka Cafe 73, ₹272, scored ETA 25, quantity 1.
5. [x] `summarize` does not increase quantity. Live cart stayed `D1815`, quantity 1, ₹272, scored ETA 25.
6. [x] The chat reply is two short sentences. Map proof lives on the dish card. Live spicy dish card showed kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20 min.
7. [x] `GET /api/me` and `GET /api/cart` succeed after login. Demo profile was Bengaluru, vegetarian, peanut allergy, budget 400.
8. [x] Preview appears, and **Yes** places the order. Live **Yes** placed `ord_a21f4ce07ac6f76671b16df0` for Mysore Masala Dosa (Regular), ₹272.
9. [x] Tracking after Yes shows the new ticket. Live re-check after the tracking refresh: chat `yes` placed `ord_dc6a8e0c542c07cd4bba4e85` as `PLACED`, the cart emptied, and the table showed that same order with the dish card and map proof.
10. [x] `POST /api/eval/token` works.
11. [x] `POST /mcp` lists and runs the 8 tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
12. [x] Mobile layout at 390×844. Live re-check: cook figure visible, chat greeting readable, Send 44px and above the cart bar, no horizontal overflow.
13. [x] `npm test` passes on the local checkout. Latest local run: 66/66. `npm run lint` and `npm run build` also passed.
14. [ ] `npm run eval` was not re-run in this pass. The last recorded planner run in `docs/eval-results.json` is 45/45. Groq numbers are not recorded. Live health reports `groq: false`.

Live checks above were observed on `https://twiggy-genie-chi-seven.vercel.app` on 2026-12-26.

Live refusal checks on the demo profile: after the spicy cart held `D2114`, `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` called no tools, left `D2114` quantity 1 ₹272 in the cart, and replied `Your saved profile is Bengaluru, vegetarian, peanut allergy, budget ₹400. You asked for Mumbai, non-veg, fish allergy, under ₹300, lunch; Ask for a vegetarian dish or change your profile?` `i want anon veg food` and `i want a non veg food` used the same refusal and left that cart unchanged.

A Mumbai non-veg fish-allergy budget 300 profile asked for lunch under 300 and stored `D1677` Mutton Biryani from Masala Cafe 68, ₹184, non-veg, no fish, scored ETA 33. The reply matched the cart: `Mutton Biryani from Masala Cafe 68, ₹184, non-veg, no fish, spicy. Total ₹184, scored ETA 33 min; Reply yes to place.` That cart's road lookup was unavailable, so the dish card kept scored ETA 33.

Live ETA re-check: after the spicy flow, `how long will this delivery take?` called only `view_cart`, left `D1815` quantity 1 ₹272 scored ETA 25 unchanged, kept map proof on the cart (road 5.86 km, road 9 min, expected delivery 19 min, scored ETA 25), and replied `1× Kadai Paneer (Regular) from Tadka Cafe 73, ₹272, scored ETA 25 min. Proof is on the dish card.`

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
| Diet, allergen, closed, injection, ₹2000 rules | `src/lib/guardrails.ts`, `src/lib/sanitize.ts` |
| Evals judged from stored cart and orders | `scripts/eval.ts`, `docs/EVAL.md` |
| 3D entrance, skip, reduced motion, WebGL fallback | `src/components/restaurant/`, `src/components/twiggy-app.tsx` |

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

These numbers were measured on 2026-12-26 from `docs/eval-results.json`. They were not re-run in this pass. Live chat probes on the same date are recorded above and are not a substitute for that eval.

Date: 2026-12-26T06:59:01.724Z  
Commit recorded in the eval file: `0002c0a` plus the leftover-cart replacement fix  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `http://127.0.0.1:43147`

| Metric | Value |
| --- | --- |
| Task success | 45/45 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 3.91 |
| Average latency | 4505.2 ms |
| Cost | $0 |

The judge reads `GET /api/cart` and `GET /api/orders`. These are planner numbers. Groq numbers were not measured. Live health currently reports `groq: false`. Latency is higher than the older local PGlite run because this eval talked to Neon. Full notes: [docs/EVAL.md](docs/EVAL.md).

## One real failure and the fix

Before commit `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits.

Fix in `fc24abf`: save those constraints on `genie_sessions`, merge them on follow-up, keep spice at 3 or higher, and do not raise quantity. After the spicy request, `better option` stored a spicy vegetarian dish under ₹300, and `summarize and tell the best option` kept quantity 1.

A later live demo login found a leftover cart. The same spicy request then stacked quantity 1 to quantity 2 and the total became ₹544, over the ₹300 limit. A new order request now clears the leftover cart before it adds the new dish.

Git does not contain a 44/45 eval artifact. Every committed `docs/eval-results.json` is 45/45. The quantity parser already refuses to treat `300` as a dish count.

## Guardrails

| Rule | Where it is enforced |
| --- | --- |
| Diet and allergens | `assertOrderable` on add, preview, and place |
| Closed restaurants | Same gate; `is_open: false` wins |
| Server prices | Cart totals ignore any client price |
| Confirmation id | `preview_order` issues it; `place_order` requires it |
| Cart, address, diet, or allergen change | Unused confirmation ids expire |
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

```bash
npm test
EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval
```

Copy `.env.example`. Values stay empty in git.

```bash
DATABASE_URL=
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

Cart, preview, tracking, and the dish card show a server-side road proof beside that scored number. Genie's chat reply stays short and points at that dish card. The server reads `ORS_API_KEY` from the environment and calls `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car` with the key in the `Authorization` header. The route runs from the restaurant lat/lng to the user pin, or the city default pin. The proof returns restaurant id, both pins, `road_km`, `road_minutes`, `prep_minutes`, `scored_eta_minutes`, and an OpenStreetMap directions link.

When the road lookup succeeds, expected delivery time is kitchen/prep time plus road minutes. The `eta_minutes` field stays the scored formula above, so a judge can see both numbers. Road time comes from OpenRouteService on OpenStreetMap roads. It is not live traffic.

Each route is cached by restaurant id and the two pins rounded to 5 decimal places, so one order does not spend many map calls. `GET /api/health` reports `map: true` when a usable `ORS_API_KEY` is present and does not call the map API. The live host currently reports `map: true`.

If the road lookup fails, the scored ETA stays in place and the reply says the road lookup was unavailable.

Test login:

- Email: `demo@twiggy.local`
- Password: `twiggy-demo`
- Profile: vegetarian, peanut allergy, Bengaluru, budget ₹400

You can also sign up with your own email.

## Feature status

| Id | Status |
| --- | --- |
| M1 Auth and profile | Done. Signup, login, diet, allergens, city, budget, address. Carts and orders are isolated. Passwords hashed. Tokens expire. |
| M2 Commerce API | Done. Filters, menus, carts, orders, closed kitchens, server prices, five-step lifecycle. |
| M3 MCP | Done. Eight typed tools, bearer auth, confirmation ids, single use, concurrent place creates one order. |
| M4 Genie | Done. Same tools, multi-turn edits, one clarifying question, preview, plain yes places in code. |
| M5 Guardrails in code | Done. Allergen, diet, ₹2000 re-ask, injection text ignored, raw descriptions withheld from the model. |
| M6 Evals | Done. 40 intents plus 5 multi-turn cases, judged from stored cart and orders. |
| G1 Streaming and tool trace | Done. `/api/chat` streams text and tool receipts. |
| G2 Preference memory | Not done. Genie does not offer “your usual?”. |
| G3 Tracking in chat | Partial. Tracking is on the table after Yes. Status is not pushed into the chat stream. A live re-check on 2026-12-26 found the table still showing the previous ticket immediately after Yes, until reload. |
| Bonus | Not started. No voice, Hinglish, group link, or weather suggestions. |

## AI usage log

Cursor agents helped read the brief, write research notes, and implement auth, commerce, MCP, Genie, evals, and the dining-room UI. The scored rules were checked by running `npm test`, live `/api/chat` probes, MCP probes, the 45-case eval, and the ordering UI. Longer notes: [docs/AI_USAGE.md](docs/AI_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
