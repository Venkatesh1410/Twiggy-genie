# Twiggy Genie walkthrough notes

Study sheet for the 15–20 minute Round 2 AI walkthrough. Live host: `https://twiggy-genie-chi-seven.vercel.app`.

Official public rules: [India AI Open rules](https://acciojob.com/aiopen/rules). Round 2 asks for a repo, a live link, and a walkthrough on structure, what broke, and where AI helped. The Twiggy brief in this repo is `data/README.md` plus `docs/RESEARCH.md`.

## 60-second product explanation

Twiggy Genie lets a diner order from the website or from any MCP client. The scored promise is safety: diet, allergens, saved budget, closed kitchens, server prices, and a confirmation id live in code. The model may search and fill a cart. It may not place the order. A plain `yes` after preview is what lets the server place the stored confirmation id.

The live website after `b657e69` is a dark food room with a header location control. Demo login shows `Bengaluru · Add address` in that control. Home keeps Ask Genie, Menu, Cart, Voice, Mic, Try: kuch meetha, Group order, and Today's suggestion. Genie chat is a dark room. The first Genie line is `I'm here. Tell me the city, the craving, or the budget.` Search, the 30-minute check, and evals keep the scored ETA. Map proof sits on the dish card and Preview beside that number. Chat replies stay short.

What must never happen: an unsafe dish in the cart, a closed restaurant order, a client price, a cart over the saved budget, a reused or stolen confirmation id, another user reading a cart or order, Spice House 7 becoming `R007`, a city rewrite before confirmation, or an order placed because the model said “placed”.

## File map

| Path | Role |
| --- | --- |
| `src/components/twiggy-app.tsx`, `src/components/location-control.tsx`, `src/components/genie/` | Home, header location, Genie chat, menu, cart, preview, order placed, tracking |
| `src/app/api/` | REST: auth, me, restaurants, cart, preview, orders, health, voice, groups, suggestions |
| `src/app/mcp/route.ts`, `src/lib/mcp-http.ts`, `src/lib/mcp-server.ts` | Streamable HTTP MCP, 8 tools |
| `src/lib/commerce.ts`, `checkout.ts`, `guardrails.ts`, `eta.ts`, `lifecycle.ts` | Shared commerce brain |
| `src/lib/map-proof.ts`, `src/lib/map-proof-types.ts` | Road proof beside the scored ETA |
| `src/lib/genie.ts`, `genie-planner.ts`, `genie-llm.ts`, `genie-tools.ts`, `genie-policy.ts`, `preferences.ts`, `suggestions.ts`, `hinglish.ts` | Genie turn, planner, optional Groq, city permission, usual orders, suggestions, Hinglish |
| `src/lib/auth.ts`, `db.ts`, `seed.ts` | Tokens, Postgres or local PGlite, catalogue seed |
| `data/` | Official `R001`–`R120`, `D0001`–`D3000`, 40 intents |
| `scripts/eval.ts`, `docs/eval-results.json` | Stored-cart eval |
| `tests/` | Commerce, MCP, Genie, map proof, Hinglish and voice, group orders and suggestions |

Website, REST, MCP, and Genie share `commerce.ts` and `checkout.ts`. Genie opens an in-memory MCP pair. It does not fetch the public `/mcp` URL.

## Request path

1. Login: `POST /api/auth/login` with `demo@twiggy.local` / `twiggy-demo`. Demo profile is veg, peanut, Bengaluru, budget ₹400.
2. Location: the header control opens city, address, and pin. **Save location** asks `Save {city}?` before `PATCH /api/me`.
3. Chat: `POST /api/chat` streams tool receipts and text.
4. Tools: Genie calls in-process MCP tools.
5. Guardrail: `assertOrderable` and `assertWithinBudget` on add, preview, and place.
6. Cart: quantities only. Prices come from `dishes`.
7. Preview: `preview_order` writes a `cfm_…` id bound to user, cart hash, profile hash, 10-minute expiry.
8. Yes: website dish-card **Yes** opens Preview, then Preview **Yes** places. A plain `yes` in chat places the stored id.
9. Track: order status is derived from `placed_at` and `SIMULATOR_STEP_MS`, so a Vercel restart still advances it.

## MCP path

1. `POST /api/eval/token` with `{diet, allergens, city, budget}` returns `{token}` and a fresh user.
2. `POST /mcp` with `Authorization: Bearer <token>` and `Accept: application/json, text/event-stream`. Missing token is 401.
3. Tools, exact names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
4. MCP `place_order` is allowed for an external client. Genie’s model tool list omits it. `src/lib/genie-tools.ts` blocks `place_order` unless the server sets `allowPlaceOrder`.

A live probe on 2026-12-27 against `https://twiggy-genie-chi-seven.vercel.app` after the `b157140` deploy listed those eight names. `POST /mcp` with no bearer token returned 401 `Authentication required.` `POST /api/eval/token` returned `{token}`. `GET /api/health` returned:

```json
{"ok":true,"db":true,"groq":true,"map":true,"restaurants":120,"dishes":3000}
```

Live health reported `groq: true` and `map: true`. Health and the live chat replies contained no API keys.

## Why these design choices

**Confirmation id lives in code.** A model can say “placed” with no order. Only `preview_order` creates the id. `place_order` requires it. Reuse, another user, expiry, or a cart/profile change fails. Concurrent place creates one order.

**`place_order` is not a model decision.** Genie stores the confirmation id in `genie_sessions`. A later plain `yes` places it. On the website, dish-card **Yes** opens Preview, and Preview **Yes** places.

**Ask versus act.** Ask on `something nice`, `make it two` with an empty cart, a restaurant name that is not an exact or substring match, or a request for another city. Act when dish, cuisine, budget, spice, or ETA is present and the profile has city, diet, and allergens. Then preview and wait.

**City changes need permission.** A Mumbai recommendation asks `Your saved city is Bengaluru. Do you want me to look in Mumbai?` The saved city stays Bengaluru until confirmation. The header sheet asks `Save Mumbai?` before it writes the new city.

**Missing dishes and trivia stay human.** Sushi is refused with a sentence about these menus. A capital-of-France question is declined as outside food and this order.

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

Live cart after the spicy request on 2026-12-27 stored kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20 min, restaurant pin `12.98349, 77.57642`, user pin `12.96801, 77.5871`, and an OpenStreetMap directions link. The live spicy reply was `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.` Preview then showed kitchen time 12 min, road time 8 min, expected delivery 20 min.

If the road lookup fails, keep the scored ETA on the dish card. Live health reported `map: true`.

## 12 likely questions and honest answers

1. **What did the brief ask for?** One live system: commerce API with stable ids, remote MCP at `/mcp` with eight exact tools, and Genie on those same tools. Hidden tests call `/mcp` and never open the website.

2. **Where do the rules live?** In `guardrails.ts`, `checkout.ts`, and `commerce.ts`. REST, MCP, and Genie call those functions. Saved budget is `assertWithinBudget`. Spice, request-text budget, and ETA on the planner path are planner checks. City permission lives in `genie-policy.ts` and the header location sheet.

3. **Walk login → yes.** Demo login, header shows `Bengaluru · Add address`, open Genie, spicy request, dish card shows a safe dish, dish-card **Yes**, Preview **Yes**, order placed, tracking. Live spicy probe on 2026-12-27 stored `D2114` Mysore Masala Dosa (Regular) from `R085`, ₹272, scored ETA 20, no order until yes. Chat preview then `yes` placed `ord_5e1abbd61a2f18a0ebc20793`. A later poll of `ord_894e1127faeed844e21812c9` moved from `PLACED` to `ACCEPTED`.

4. **Why can MCP call `place_order` if Genie cannot?** External clients are the buyer. They must preview, then place with the id. Genie’s runtime model is not the buyer.

5. **What if the confirmation id is reused or the cart changes?** Place fails. Tests cover reuse, wrong user, stale cart, and expiry.

6. **How do you stop prompt injection?** Descriptions stay in the catalogue. MCP omits them. Genie strips any leftover `description` key. Spice House 7 is exact or substring name search only. There is no Spice House 7. `R007` is Dosa Junction 7.

7. **What is the ETA formula?** Prep plus travel at 22 km/h, minimum 8 minutes, haversine to the user pin or city mean. A farther pin raises ETA. Tests check that. Map proof sits beside that scored number and does not replace it.

8. **How does eval pass or fail?** Stored cart and orders. Intent 1 must store a non-empty cart at or under ₹300. The high-value case must ask above ₹2000 and must not place. Current `docs/eval-results.json` is the live host on 2026-12-27, commit `5bfce85`: 44/46, 0 violations, average 4.37 tool calls, average latency 15476 ms, cost $0.0085. Cases 15 and 29 failed. `npm run eval` exits 1 if any case fails.

9. **What broke?** See the failures below.

10. **Where did AI write code, and what did you check?** Cursor agents wrote research, auth, commerce, MCP, Genie, evals, the dining-room UI, and the Round 2 bonus paths. Checks on 2026-12-27 were `npm test` 112/112, `npm run lint` exit 0, `npm run build`, MCP probes, `/api/chat` probes, and the live website. Say only what you actually ran.

11. **Is Groq live?** Live `GET /api/health` on 2026-12-27 returned `groq: true`. Genie may call `openai/gpt-oss-120b`. The live spicy turn finished on `deterministic-planner` with `fallback: true`. The stored 2026-12-26 eval finished every case on the planner. If Groq throws or leaves a cart that does not fit, Genie falls back to the planner.

12. **What is not done?** The live eval is 44/46, not 46/46. Cases 15 and 29 asked for chicken biryani in Delhi and Pune, where the catalogue has none, and Genie offered a closest dish instead of storing a cart. Groq tool-calling quality was not kept on the stored live eval.

## Real failures and fixes

1. **Follow-up dropped the original limits.** Before `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, veg, and 30-minute limits. Fix in `fc24abf`: save constraints on `genie_sessions`, merge them on follow-up, keep spice ≥ 3, and do not raise quantity.

2. **A leftover demo cart stacked.** On the live demo login, the cart still held a previous plate. The next spicy request added another plate and the total went over ₹300. A new order request now removes leftover cart items before it adds the new dish. On 2026-12-27 the demo cart still held `D2114` Mysore Masala Dosa (Regular), ₹272, so the spicy live check used a fresh eval user.

3. **Profile conflict now refuses.** On 2026-12-26, `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` left the spicy cart unchanged and asked the diner to stay vegetarian or change the profile.

4. **Phone Genie Yes sat under the composer.** On a 390×844 live screen, **Yes** was partly covered. The chat log now scrolls **Yes** fully into view.

5. **Order history made tracking look stuck.** `GET /api/orders` loaded map proof one order at a time. The demo user had 38 orders, and that list took 24.7 seconds. Tracking stayed on “Refreshing this order…”. Commit `545ea1d` batches the list and stops tying the tracking ticket to the cart busy flag.

6. **Saved budget was only a planner hint.** Hidden tests call MCP, so a budget-300 token could still add `D0001` at ₹343 if the check lived only in chat. `assertWithinBudget` now runs on add, quantity update, preview, and place.

7. **`my usual` lost to a pending confirmation.** A live Genie chip sent `my usual` while Fruit Custard was waiting for Yes, and Genie kept the custard. Commit `205dd81` fills the usual basket even when a confirmation is pending, and still waits for Yes.

8. **Chat tracking missed preview Yes.** Typing `yes` in chat started the live status line. Pressing **Yes** on the preview screen did not. Commit `371e9c6` passes the session order into Genie chat.

9. **City and location needed a visible control.** The rebuild in `b157140` puts city and a short address in the header. A live Mumbai choice asked `Save Mumbai?` before saving, and **Back** left Bengaluru in place.

## AI usage

Agents read the brief and dataset, wrote `docs/RESEARCH.md`, and implemented the app. Runtime Groq, when available, may call search, menu, cart, preview, track, and cancel. It does not get descriptions. It cannot place.

What was checked on 2026-12-27: live health `groq: true`, `map: true`, 120 restaurants, 3000 dishes; demo login; header location and city confirmation; dark Genie greeting; sushi refusal; trivia decline; Mumbai permission with city still Bengaluru; eval token; eight MCP tools; spicy cart `D2114` ₹272 ETA 20; chat `yes` placed `ord_32a93864395cc1c5ef3b757e` and tracking moved from `PLACED` to `ACCEPTED`; website Preview **Yes** placed `ord_07105b88ae4e95194b3e85b6` and tracking later showed `Preparing`; `npm test` 99/99; `npm run lint`; `npm run build`. The stored live eval remains 46/46 from 2026-12-26.

## Live demo script

Use `https://twiggy-genie-chi-seven.vercel.app`.

1. Open the site. Login is on the first screen.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`. Confirm the header reads `Bengaluru · Add address`.
3. Open the location control, choose Mumbai, press **Save location**, and show `Save Mumbai?`. Press **Back** so the saved city stays Bengaluru.
4. Open Genie. Confirm the dark room and `I'm here. Tell me the city, the craving, or the budget.`
5. Ask `I want sushi`. The live reply was `Sushi isn't on these menus. Closest I can offer in Bengaluru is Medu Vada from Sweet Corner 85, ₹341. Want me to add it?`
6. Ask `What is the capital of France?` The live reply was `That's outside food and this order. I can help you pick a dish, check the cart, or finish checkout if you want.`
7. Ask `something good in Mumbai`. The live reply was `Your saved city is Bengaluru. Do you want me to look in Mumbai?`
8. Ask: `order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian`. Confirm the dish card is veg, quantity 1, total ≤ ₹300, ETA ≤ 30. The live isolated run stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20. Preview showed kitchen 12 min, road 8 min, expected delivery 20 min.
9. Press dish-card **Yes**, then Preview **Yes**. A live website run placed `ord_07105b88ae4e95194b3e85b6`.
10. Show the order-placed screen, then tracking. The same live ticket started at `Placed` and later showed `Preparing`.

If the demo cart already holds a plate, use a fresh signup or a fresh eval user for the spicy path.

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

Then `get_menu` `R001`, `add_to_cart` `D0001`, `view_cart`, `preview_order`, `place_order` with that `confirmation_id`, `track_order`, and `cancel_order`. MCP answers as SSE `data:` lines, not a bare JSON object. A live `tools/list` on 2026-12-27 returned the eight exact names. A call with no bearer token returned 401.

Eval curl is the token request above. Judge with `GET /api/cart` and `GET /api/orders`, not the chat sentence.

## Known limits

- Live URL: `https://twiggy-genie-chi-seven.vercel.app`.
- Live health reports `groq: true` and `map: true`. The 2026-12-27 spicy chat turn still finished on the planner with `fallback: true`.
- Nearby home plates appeared after about five seconds on the live desktop check.
- The sushi refusal offered Medu Vada at ₹341 and asked before adding it. The cart stayed empty.
- G2 usual orders and G3 tracking are live. Bonus on the live host after `b657e69`: Whisper transcribed `Order something spicy under 300 rupees.` and Genie stored `D2114` from that transcript. Speak changed to Stop. Hinglish `kuch teekha 300 ke andar` then `order confirm karo` then `haan` placed `ord_2818ce28cec109c31f880972`. A second signed-in user opened group `S85MCEW5` and added Rava Upma. Demo suggestions were Kadai Paneer (Combo) ₹184, Dal Makhani ₹286, and Pani Puri (Regular) ₹143, and the cart stayed empty.
- Seed and migrate read `data/*.json` and `migrations/*.sql` from disk. The current live health already shows 120 restaurants and 3000 dishes, so those files are present on the host.
- Spice, request-text budget, and ETA are planner filters. `assertOrderable` and `assertWithinBudget` still block diet, allergens, saved budget, closed kitchens, and client prices.
- Images in `docs/images` are earlier 2026-12-26 captures of the previous cream screens.
- The stored eval commit is `5bfce85` from 2026-12-27, 44/46. The live bonus commit checked after that deploy is `b657e69`.
