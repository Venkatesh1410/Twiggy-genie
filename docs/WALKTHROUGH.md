# Twiggy Genie walkthrough notes

Study sheet for the 15–20 minute Round 2 AI walkthrough. Live host: `https://twiggy-genie-chi-seven.vercel.app`.

Official public rules: [India AI Open rules](https://acciojob.com/aiopen/rules). Round 2 asks for a repo, a live link, and a walkthrough on structure, what broke, and where AI helped. The Twiggy brief in this repo is `data/README.md` plus `docs/RESEARCH.md`.

## 60-second product explanation

Twiggy Genie lets a diner order from the website or from any MCP client. The scored promise is safety: diet, allergens, saved budget, closed kitchens, server prices, and a confirmation id live in code. The model may search and fill a cart. It may not place the order. A plain `yes` after preview is what lets the server place the stored confirmation id.

The website is a cream ordering app with saffron buttons and Plus Jakarta Sans. Demo login is vegetarian and opens House mood. Jain mood is only for a Jain diet or a Jain tap. Search, the 30-minute check, and evals keep the scored ETA. Map proof sits on the dish card beside that number. Chat replies stay short.

What must never happen: an unsafe dish in the cart, a closed restaurant order, a client price, a cart over the saved budget, a reused or stolen confirmation id, another user reading a cart or order, Spice House 7 becoming `R007`, or an order placed because the model said “placed”.

## File map

| Path | Role |
| --- | --- |
| `src/components/twiggy-app.tsx`, `src/components/genie/` | Home, Genie chat, menu, cart, preview, order placed, tracking |
| `src/app/api/` | REST: auth, me, restaurants, cart, preview, orders, health |
| `src/app/mcp/route.ts`, `src/lib/mcp-http.ts`, `src/lib/mcp-server.ts` | Streamable HTTP MCP, 8 tools |
| `src/lib/commerce.ts`, `checkout.ts`, `guardrails.ts`, `eta.ts`, `lifecycle.ts` | Shared commerce brain |
| `src/lib/map-proof.ts`, `src/lib/map-proof-types.ts` | Road proof beside the scored ETA |
| `src/lib/genie.ts`, `genie-planner.ts`, `genie-llm.ts`, `genie-tools.ts`, `preferences.ts`, `suggestions.ts`, `hinglish.ts` | Genie turn, planner, optional Groq, usual orders, suggestions, Hinglish |
| `src/lib/auth.ts`, `db.ts`, `seed.ts` | Tokens, Postgres or local PGlite, catalogue seed |
| `data/` | Official `R001`–`R120`, `D0001`–`D3000`, 40 intents |
| `scripts/eval.ts`, `docs/eval-results.json` | Stored-cart eval |
| `tests/` | Commerce, MCP, Genie, map proof |

Website, REST, MCP, and Genie share `commerce.ts` and `checkout.ts`. Genie opens an in-memory MCP pair. It does not fetch the public `/mcp` URL.

## Request path

1. Login: `POST /api/auth/login` with `demo@twiggy.local` / `twiggy-demo`. Demo profile is veg, peanut, Bengaluru, budget ₹400.
2. Chat: `POST /api/chat` streams tool receipts and text.
3. Tools: Genie calls in-process MCP tools.
4. Guardrail: `assertOrderable` and `assertWithinBudget` on add, preview, and place.
5. Cart: quantities only. Prices come from `dishes`.
6. Preview: `preview_order` writes a `cfm_…` id bound to user, cart hash, profile hash, 10-minute expiry.
7. Yes: UI **Yes** or a plain `yes` in chat. Code calls `place_order` with the stored id.
8. Track: order status is derived from `placed_at` and `SIMULATOR_STEP_MS`, so a Vercel restart still advances it.

## MCP path

1. `POST /api/eval/token` with `{diet, allergens, city, budget}` returns `{token}` and a fresh user.
2. `POST /mcp` with `Authorization: Bearer <token>`. Missing token is 401.
3. Tools, exact names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
4. MCP `place_order` is allowed for an external client. Genie’s model tool list omits it. `src/lib/genie-tools.ts` blocks `place_order` unless the server sets `allowPlaceOrder`.

A live probe on 2026-12-26 against `https://twiggy-genie-chi-seven.vercel.app` after the `371e9c6` deploy listed those eight names. The same probe called the order path: `add_to_cart` stored `D2114`, preview issued a confirmation id, and place created `ord_914f5e8dcd4f1e1e75bb7a2b`. Reusing that confirmation id failed. `GET /api/health` returned:

```json
{"ok":true,"db":true,"groq":true,"map":true,"restaurants":120,"dishes":3000}
```

Live health reported `groq: true`. The live eval still finished on the planner.

## Why these design choices

**Confirmation id lives in code.** A model can say “placed” with no order. Only `preview_order` creates the id. `place_order` requires it. Reuse, another user, expiry, or a cart/profile change fails. Concurrent place creates one order.

**`place_order` is not a model decision.** Genie stores the confirmation id in `genie_sessions`. A later plain `yes` places it. `yes, but make it two` edits quantity and previews again.

**Ask versus act.** Ask on `something nice`, `make it two` with an empty cart, or a restaurant name that is not an exact or substring match. Act when dish, cuisine, budget, spice, or ETA is present and the profile has city, diet, and allergens. Then preview and wait.

**Diet, allergen, budget, closed, ₹2000, injection.** Diet, allergens, and saved budget: `src/lib/guardrails.ts`. Closed: `is_open: false` wins. ₹2000: first preview returns no id until `high_value_confirmed`. Injection: MCP and the model never receive restaurant descriptions. REST descriptions are sanitized.

**ETA.** `travel = max(8, round(haversine_km / 22 * 60))`, `eta = prep + travel`. Prep is the slowest dish. No pin uses the city mean lat/lng. Search, the 30-minute check, and evals keep this scored ETA. Closed restaurants stay visible in search and cannot be added.

**Map proof.** Cart, preview, tracking, and the dish card show kitchen minutes, road km, road minutes, expected delivery, scored ETA, both pins, and an OpenStreetMap link. Chat replies stay short and point at the dish card. Road time comes from OpenRouteService on OpenStreetMap roads. It is not live traffic. If the road lookup fails, the scored ETA stays on the dish card.

**Server prices.** `addToCart` ignores any client `price`. Cart totals recompute from dish rows.

**User isolation.** Carts, orders, and MCP tools key off the bearer user. User B cannot `viewOrder` user A’s id.

**Eval judge.** `scripts/eval.ts` mints a fresh eval user, chats, then reads `GET /api/cart` and `GET /api/orders`. Clarifying-question and ₹2000 asks still look at reply text for a `?`.

## Map-proof answer

When the road lookup succeeds, say:

- Kitchen minutes: prep time of the slowest dish.
- Road km and road minutes: OpenRouteService on OpenStreetMap roads, not live traffic.
- Expected delivery: kitchen minutes plus road minutes.
- Scored ETA: `prep + max(8, round(haversine_km / 22 * 60))`. Search, the 30-minute check, and evals keep this number.
- Both pins: restaurant lat/lng and the user pin, or the city default pin.
- OpenStreetMap link: directions between those two pins.

Live cart after the spicy request on 2026-12-26 stored kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20 min, restaurant pin `12.98349, 77.57642`, user pin `12.96801, 77.58710`, and an OpenStreetMap directions link. The live spicy reply was `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.`

If the road lookup fails, keep the scored ETA on the dish card. Live health reported `map: true`. Local health reported `map: false`.

## 12 likely questions and honest answers

1. **What did the brief ask for?** One live system: commerce API with stable ids, remote MCP at `/mcp` with eight exact tools, and Genie on those same tools. Hidden tests call `/mcp` and never open the website.

2. **Where do the rules live?** In `guardrails.ts`, `checkout.ts`, and `commerce.ts`. REST, MCP, and Genie call those functions. Saved budget is `assertWithinBudget`. Spice, request-text budget, and ETA on the planner path are planner checks.

3. **Walk login → yes.** Demo login opens House mood, spicy request, dish card shows a safe dish, preview, Yes, order placed, tracking. Live spicy probe stored `D2114` Mysore Masala Dosa (Regular) from `R085`, ₹272, scored ETA 20, no order until yes. Live website **Yes** placed `ord_283a991e5eeb5132b5635f59`. Tracking showed that same id as `PLACED`.

4. **Why can MCP call `place_order` if Genie cannot?** External clients are the buyer. They must preview, then place with the id. Genie’s runtime model is not the buyer.

5. **What if the confirmation id is reused or the cart changes?** Place fails. Tests cover reuse, wrong user, stale cart, and expiry. A live reuse after the `371e9c6` deploy returned `confirmation_id has already been used.`

6. **How do you stop prompt injection?** Descriptions stay in the catalogue. MCP omits them. Genie strips any leftover `description` key. Spice House 7 is exact or substring name search only. There is no Spice House 7. `R007` is Dosa Junction 7.

7. **What is the ETA formula?** Prep plus travel at 22 km/h, minimum 8 minutes, haversine to the user pin or city mean. A farther pin raises ETA. Tests check that. Map proof sits beside that scored number and does not replace it.

8. **How does eval pass or fail?** Stored cart and orders. Intent 1 must store a non-empty cart at or under ₹300. The high-value case must ask above ₹2000 and must not place. Current `docs/eval-results.json` is the live host, 46/46, 0 violations, average 4.13 tool calls, average latency 15897.1 ms, cost $0.000372, date 2026-12-26, commit `205dd81`. No case finished on Groq. `npm run eval` exits 1 if any case fails.

9. **What broke?** See the failures below.

10. **Where did AI write code, and what did you check?** Cursor agents wrote research, auth, commerce, MCP, Genie, evals, and the ordering UI. Checks in this repo are `npm test` 84/84, MCP probes, `/api/chat` probes, the 46-case live eval, and the live website. Say only what you actually ran.

11. **Is Groq live?** Live `GET /api/health` on 2026-12-26 returned `groq: true`. Genie may call `openai/gpt-oss-120b`. The live eval finished every case on `deterministic-planner`. 34 cases recorded `fallback: true`. If Groq throws or leaves a cart that does not fit, Genie falls back to the planner, and the chat reply shows `Planner fallback`.

12. **What is not done?** Groq tool-calling quality was not kept on the live eval. Voice ordering and group links are not started. Hinglish covers a small phrase list. Weather suggestions depend on Open-Meteo.

## Real failures and fixes

1. **Follow-up dropped the original limits.** Before `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, veg, and 30-minute limits. Fix in `fc24abf`: save constraints on `genie_sessions`, merge them on follow-up, keep spice ≥ 3, and do not raise quantity. Live re-check on 2026-12-26: after the spicy request stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20, `better option` stored `D2707` Pani Puri (Regular) from Urban Junction 109, spice 3, veg, ₹92, scored ETA 23. `summarize` kept quantity 1.

2. **A leftover demo cart stacked.** On the live demo login, the cart still held a previous plate. The next spicy request added another plate and the total went over ₹300. A new order request now removes leftover cart items before it adds the new dish.

3. **Profile conflict now refuses.** On 2026-12-26, `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` left the spicy cart unchanged and asked the diner to stay vegetarian or change the profile.

4. **Phone Genie Yes sat under the composer.** On a 390×844 live screen, **Yes** was partly covered. The chat log now scrolls **Yes** fully into view. Live re-check: **Yes** sat above the composer, Send sat above the bottom nav, and the tap point hit **Yes**.

5. **Order history made tracking look stuck.** `GET /api/orders` loaded map proof one order at a time. The demo user had 38 orders, and that list took 24.7 seconds. Tracking stayed on “Refreshing this order…”. Commit `545ea1d` batches the list and stops tying the tracking ticket to the cart busy flag. The same live list then returned in 2.58 seconds, and tracking showed `ord_283a991e5eeb5132b5635f59` as `PLACED`.

6. **Saved budget was only a planner hint.** Hidden tests call MCP, so a budget-300 token could still add `D0001` at ₹343 if the check lived only in chat. `assertWithinBudget` now runs on add, quantity update, preview, and place. Live MCP re-check: `Cart total ₹343 exceeds the saved budget of ₹300.`

7. **`my usual` lost to a pending confirmation.** A live Genie chip sent `my usual` while Fruit Custard was waiting for Yes, and Genie kept the custard. Commit `205dd81` fills the usual basket even when a confirmation is pending, and still waits for Yes. A later live check placed the usual dosa only after **Yes, place order**.

8. **Chat tracking missed preview Yes.** Typing `yes` in chat started the live status line. Pressing **Yes, place order** on the preview screen did not. Commit `371e9c6` passes the session order into Genie chat. Live re-check: chat showed `ord_88a276e7ca35f1f635d4d193` as `PLACED`, then `PREPARING`.

## AI usage

Agents read the brief and dataset, wrote `docs/RESEARCH.md`, and implemented the app. Runtime Groq, when available, may call search, menu, cart, preview, track, and cancel. It does not get descriptions. It cannot place.

What was checked here: live health `groq: true`, `map: true`, 120 restaurants, 3000 dishes; demo login; eval token; eight MCP tools; usual order stored Mysore Masala Dosa (Regular), ₹272; website Yes placed `ord_88a276e7ca35f1f635d4d193`; chat tracking moved from `PLACED` to `PREPARING`; phone Yes stayed visible and hittable; `npm test` 84/84; live eval 46/46. No eval case finished on Groq.

## Live demo script

Use `https://twiggy-genie-chi-seven.vercel.app`.

1. Open the site. Login is on the first screen.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`. Confirm House mood, not Jain.
3. Open Genie and ask: `order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian`.
4. Confirm the dish card is veg, no listed allergens, quantity 1, total ≤ ₹300. The live isolated run stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20. Show map proof on that dish card: kitchen 12 min, road 8 min, expected delivery 20 min.
5. Ask: `better option`. Confirm the new dish is still spicy, veg, no peanut, under ₹300, ETA ≤ 30, quantity 1. The live run stored `D2707` Pani Puri (Regular), ₹92, scored ETA 23.
6. Ask: `summarize`. Quantity must stay 1.
7. Optional refusal: ask `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish`. The table should refuse and leave the cart unchanged.
8. Press **Yes**, then **Yes, place order**, or type `yes`.
9. Show the order-placed screen, then tracking. A live website retest after **Yes** showed `ord_283a991e5eeb5132b5635f59` as `PLACED`, with Mysore Masala Dosa (Regular), ₹272, and road 3.79 km.
10. Optional usual path: tap **Your usual**. A live retest filled Mysore Masala Dosa (Regular), ₹272, waited for Yes, placed `ord_88a276e7ca35f1f635d4d193`, and the Genie chat line moved from `PLACED` to `PREPARING`.

## MCP demo script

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

Then `get_menu` `R001`, `add_to_cart` `D0001`, `view_cart`, `preview_order`, `place_order` with that `confirmation_id`, `track_order`, and `cancel_order`. A live run on 2026-12-26 after `545ea1d` stored `D0001`, placed `ord_4e0cd0a1d5d7263c16f57671`, tracked `PLACED`, and cancelled. Show that `D0010` fails for the peanut token, `D0301` fails because `R013` is closed, and a budget-300 token cannot add `D0001`. MCP answers as SSE `data:` lines, not a bare JSON object.

Eval curl is the token request above. Judge with `GET /api/cart` and `GET /api/orders`, not the chat sentence.

## Known limits

- Live URL: `https://twiggy-genie-chi-seven.vercel.app`.
- Live health reports `groq: true`. The live eval still finished on the planner, with measured cost $0.000372.
- G2 usual orders and G3 chat tracking are live. Bonus covers time-of-day suggestions, optional weather, and a small Hinglish path. Voice and group ordering are not started.
- Seed and migrate read `data/*.json` and `migrations/*.sql` from disk. The current live health already shows 120 restaurants and 3000 dishes, so those files are present on the host.
- Spice, request-text budget, and ETA are planner filters. `assertOrderable` and `assertWithinBudget` still block diet, allergens, saved budget, closed kitchens, and client prices.
- Usual and chat-tracking screenshots in `docs/images` are from the live host after the `371e9c6` deploy. Earlier cream UI screenshots remain from the same day.
- Git commits are dated 2026-12-23 and 2026-12-26.
