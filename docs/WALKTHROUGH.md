# Twiggy Genie walkthrough notes

Study sheet for the 15–20 minute Round 2 AI walkthrough. Live host: `https://twiggy-genie-chi-seven.vercel.app`.

Official public rules: [India AI Open rules](https://acciojob.com/aiopen/rules). Round 2 asks for a repo, a live link, and a walkthrough on structure, what broke, and where AI helped. The Twiggy brief in this repo is `data/README.md` plus `docs/RESEARCH.md`.

## 60-second product explanation

Twiggy Genie lets a diner order from the website or from any MCP client. The scored promise is safety: diet, allergens, closed kitchens, server prices, and a confirmation id live in code. The model may search and fill a cart. It may not place the order. A plain `yes` after preview is what lets the server place the stored confirmation id.

The website is a dark charcoal ordering app with gold buttons and Plus Jakarta Sans. Demo login is vegetarian and opens House mood. Jain mood is only for a Jain diet or a Jain tap. Search, the 30-minute check, and evals keep the scored ETA. Map proof sits on the dish card beside that number. Chat replies stay short.

What must never happen: an unsafe dish in the cart, a closed restaurant order, a client price, a reused or stolen confirmation id, another user reading a cart or order, Spice House 7 becoming `R007`, or an order placed because the model said “placed”.

## File map

| Path | Role |
| --- | --- |
| `src/components/twiggy-app.tsx`, `src/components/restaurant/` | Home, skip, Genie chat, menu, cart, preview, order placed, tracking |
| `src/app/api/` | REST: auth, me, restaurants, cart, preview, orders, health |
| `src/app/mcp/route.ts`, `src/lib/mcp-http.ts`, `src/lib/mcp-server.ts` | Streamable HTTP MCP, 8 tools |
| `src/lib/commerce.ts`, `checkout.ts`, `guardrails.ts`, `eta.ts`, `lifecycle.ts` | Shared commerce brain |
| `src/lib/map-proof.ts`, `src/lib/map-proof-types.ts` | Road proof beside the scored ETA |
| `src/lib/genie.ts`, `genie-planner.ts`, `genie-llm.ts`, `genie-tools.ts` | Genie turn, planner, optional Groq, in-process MCP |
| `src/lib/auth.ts`, `db.ts`, `seed.ts` | Tokens, Postgres or local PGlite, catalogue seed |
| `data/` | Official `R001`–`R120`, `D0001`–`D3000`, 40 intents |
| `scripts/eval.ts`, `docs/eval-results.json` | Stored-cart eval |
| `tests/` | Commerce, MCP, Genie, map proof |

Website, REST, MCP, and Genie share `commerce.ts` and `checkout.ts`. Genie opens an in-memory MCP pair. It does not fetch the public `/mcp` URL.

## Request path

1. Login: `POST /api/auth/login` with `demo@twiggy.local` / `twiggy-demo`. Demo profile is veg, peanut, Bengaluru, budget ₹400.
2. Chat: `POST /api/chat` streams tool receipts and text.
3. Tools: Genie calls in-process MCP tools.
4. Guardrail: `assertOrderable` on add, preview, and place.
5. Cart: quantities only. Prices come from `dishes`.
6. Preview: `preview_order` writes a `cfm_…` id bound to user, cart hash, profile hash, 10-minute expiry.
7. Yes: UI **Yes** or a plain `yes` in chat. Code calls `place_order` with the stored id.
8. Track: order status is derived from `placed_at` and `SIMULATOR_STEP_MS`, so a Vercel restart still advances it.

## MCP path

1. `POST /api/eval/token` with `{diet, allergens, city, budget}` returns `{token}` and a fresh user.
2. `POST /mcp` with `Authorization: Bearer <token>`. Missing token is 401.
3. Tools, exact names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
4. MCP `place_order` is allowed for an external client. Genie’s model tool list omits it. `src/lib/genie-tools.ts` blocks `place_order` unless the server sets `allowPlaceOrder`.

A live probe on 2026-12-26 against `https://twiggy-genie-chi-seven.vercel.app` listed those eight names. An earlier same-day run called each one: demo-profile MCP stored `D0001` Mysore Masala Dosa at ₹343 from `R001`, previewed, placed `ord_05f28af61dd14215e032f27f`, tracked `PLACED`, and cancelled it. After the redesign deploy, `tools/list` still returned those eight names. `GET /api/health` returned:

```json
{"ok":true,"db":true,"groq":false,"map":true,"restaurants":120,"dishes":3000}
```

Live health reported `groq: false`, so live Genie is on the planner.

## Why these design choices

**Confirmation id lives in code.** A model can say “placed” with no order. Only `preview_order` creates the id. `place_order` requires it. Reuse, another user, expiry, or a cart/profile change fails. Concurrent place creates one order.

**`place_order` is not a model decision.** Genie stores the confirmation id in `genie_sessions`. A later plain `yes` places it. `yes, but make it two` edits quantity and previews again.

**Ask versus act.** Ask on `something nice`, `make it two` with an empty cart, or a restaurant name that is not an exact or substring match. Act when dish, cuisine, budget, spice, or ETA is present and the profile has city, diet, and allergens. Then preview and wait.

**Diet, allergen, closed, ₹2000, injection.** Diet and allergens: `src/lib/guardrails.ts`. Closed: `is_open: false` wins. ₹2000: first preview returns no id until `high_value_confirmed`. Injection: MCP and the model never receive restaurant descriptions. REST descriptions are sanitized.

**ETA.** `travel = max(8, round(haversine_km / 22 * 60))`, `eta = prep + travel`. Prep is the slowest dish. No pin uses the city mean lat/lng. Search, the 30-minute check, and evals keep this scored ETA. Closed restaurants stay visible in search unless `orderable` is set, and they cannot be added.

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

Live cart after the spicy request on 2026-12-26 stored kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20 min, restaurant pin `12.98349, 77.57642`, user pin `12.96801, 77.58710`, and an OpenStreetMap directions link. The live spicy reply was `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.` The website then added `Proof is on the dish card.`

If the road lookup fails, keep the scored ETA on the dish card. Live health reported `map: true`. A live Mumbai non-veg cart for `D1677` Mutton Biryani still had `road_lookup_available: false`, so that ticket kept scored ETA 33 with no road km.

## 12 likely questions and honest answers

1. **What did the brief ask for?** One live system: commerce API with stable ids, remote MCP at `/mcp` with eight exact tools, and Genie on those same tools. Hidden tests call `/mcp` and never open the website.

2. **Where do the rules live?** In `guardrails.ts`, `checkout.ts`, and `commerce.ts`. REST, MCP, and Genie call those functions. Spice, budget, and ETA on the Groq path are prompt plus planner, not `assertOrderable`.

3. **Walk login → yes.** Demo login opens House mood, spicy request, dish card shows a safe dish, preview, Yes, order placed, tracking. Live spicy probe stored `D2114` Mysore Masala Dosa (Regular) from `R085`, ₹272, scored ETA 20, no order until yes. Live website **Yes** placed `ord_a742c79550cad4fbd2361c8f`. Phone **Yes** placed `ord_2482e4488a616357ff4b238b`. Both tracking screens showed `PLACED`.

4. **Why can MCP call `place_order` if Genie cannot?** External clients are the buyer. They must preview, then place with the id. Genie’s runtime model is not the buyer.

5. **What if the confirmation id is reused or the cart changes?** Place fails. Tests cover reuse, wrong user, stale cart, and expiry.

6. **How do you stop prompt injection?** Descriptions stay in the catalogue. MCP omits them. Genie strips any leftover `description` key. Spice House 7 is exact or substring name search only. There is no Spice House 7. `R007` is Dosa Junction 7.

7. **What is the ETA formula?** Prep plus travel at 22 km/h, minimum 8 minutes, haversine to the user pin or city mean. A farther pin raises ETA. Tests check that. Map proof sits beside that scored number and does not replace it.

8. **How does eval pass or fail?** Stored cart and orders. Intent 1 must store a non-empty cart at or under ₹300. Intent 5 must ask above ₹2000 and must not place. Current `docs/eval-results.json` is planner, 45/45, 0 violations, average 3.91 tool calls, average latency 4505.2 ms, cost $0, date 2026-12-26. Those are not Groq numbers. `npm run eval` exits 1 if any case fails. This walkthrough pass did not re-run eval.

9. **What broke?** See the failures below. Do not recite a 44/45 eval unless you can show that artifact. Every committed `docs/eval-results.json` is 45/45. The first Genie commit `32dc348` already parses quantity only from dish counts.

10. **Where did AI write code, and what did you check?** Cursor agents wrote research, auth, commerce, MCP, Genie, evals, and the ordering UI. Checks in this repo are `npm test` 67/67, MCP probes, `/api/chat` probes, and the 45-case planner eval. `docs/AI_USAGE.md` does not record a separate personal checklist. Say only what you actually ran.

11. **Is Groq live?** Live `GET /api/health` on 2026-12-26 returned `groq: false`. Live Genie uses the deterministic planner. A live spicy chat `done` event reported `model: deterministic-planner` and `fallback: true`. If Groq is available later and throws, `runSafeLlm` falls back to the planner, and the chat reply shows `Planner fallback`.

12. **What is not done?** Groq evals were not run. Live health currently reports `groq: false`. G2 preference memory is not done. G3 tracking is on the order-placed and tracking screens, not pushed into chat. Bonus voice, Hinglish, group link, and weather are not started. Spice, budget, and ETA on a Groq turn are planner and prompt checks, not `assertOrderable`. The ETA-question fix is live. A live re-check on 2026-12-26 left the cart unchanged and kept map proof on the dish card. After website **Yes**, tracking showed the new placed order without a reload.

## Real failures and fixes

1. **Follow-up dropped the original limits.** Before `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, veg, and 30-minute limits. Fix in `fc24abf`: save constraints on `genie_sessions`, merge them on follow-up, keep spice ≥ 3, and do not raise quantity. Live re-check on 2026-12-26: after `spicy vegetarian under 300 and 30 minutes` stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20, `better option` stored `D1815` Kadai Paneer (Regular) from Tadka Cafe 73, spice 4, veg, ₹272, scored ETA 25. `summarize` kept quantity 1.

2. **Vercel DB guard missed `VERCEL`.** Before this ship commit, `src/lib/db.ts` refused PGlite only when `CURSOR_APP_ID` was set. A Vercel host with no `DATABASE_URL` could open in-memory PGlite, and carts would vanish across isolates. The fix refuses PGlite when `VERCEL`, `NODE_ENV=production`, or `CURSOR_APP_ID` is set and `DATABASE_URL` is missing. Production still needs `DATABASE_URL`.

3. **A leftover demo cart stacked.** On the live demo login, the cart still held Mysore Masala Dosa quantity 1 from an earlier session. The next spicy request added another plate, quantity became 2, and the total became ₹544, over ₹300. Genie then asked whether to pick a cheaper dish. A new order request now removes leftover cart items before it adds the new dish. After that, the same request stores quantity 1.

4. **An ETA question mutated the cart.** Asking `how long will this delivery take?` previously searched, removed the current dish, added another dish, and previewed again. Before the fix, a live re-check showed that bug: after the spicy cart held Mysore Masala Dosa, ₹272, scored ETA 20, the ETA question called `search_restaurants`, `get_menu`, `remove_from_cart`, `add_to_cart`, and `preview_order`, then stored Medu Vada, ₹341, scored ETA 23. The fix answers from the current cart and does not change dish, quantity, total, or scored ETA. A later live re-check on 2026-12-26 after the redesign: the ETA question called only `view_cart`, kept `D2707` Pani Puri (Regular), quantity 1, ₹92, scored ETA 23, kept map proof on the cart, and replied `1× Pani Puri (Regular) from Urban Junction 109, ₹92, scored ETA 23 min. Proof is on the dish card.` Local `npm test` covers that case.

5. **Profile conflict now refuses.** On 2026-12-26, `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` called no tools, left the spicy `D2114` cart unchanged, and asked the diner to stay vegetarian or change the profile. `i want anon veg food` and `i want a non veg food` did the same. The reply did not serve a Bengaluru vegetarian dish.

6. **Tracking after Yes kept the previous ticket.** On the live website, **Yes** placed a new order, but the table immediately continued to show the previous order id. The table now waits for the cart and latest order refresh before the turn finishes. Live re-check after the redesign: website **Yes** placed `ord_a742c79550cad4fbd2361c8f`, and tracking showed that same `PLACED` order with the dish card and road 3.79 km and 8 min.

7. **Vegetarian demo login opened Jain mood.** `moodFromProfile` mapped both `diet === "jain"` and `diet === "veg"` to mood `jain`. Vegetarian is not Jain. The live demo login now opens House. A Jain tap changes only the look. After that tap, the live profile diet stayed `veg`.

8. **Typing okay after the spicy example changed the cart.** Live `okay` was treated as a new request and replaced the pending dish. `okay` is now an ambiguous acknowledgement. Live re-check: after the spicy preview, `okay` called only `view_cart`, kept `D2114` quantity 1 ₹272, kept the confirmation id, and asked for Yes.

The docs also tell a 44/45 story: intent 1 treated `300` as quantity, then intent 5 never asked above ₹2000. Git does not contain that failing eval. The quantity parser in `32dc348` already refuses that parse. If asked, say the current parser and the current eval file, and do not invent a failing commit.

## AI usage

Agents read the brief and dataset, wrote `docs/RESEARCH.md`, and implemented the app. Runtime Groq, when available, may call search, menu, cart, preview, track, and cancel. It does not get descriptions. It cannot place. Follow-ups `better option`, summarize, and best option go to the planner even if Groq is on.

What was checked here: live health `groq: false`, `map: true`, 120 restaurants, 3000 dishes; demo login opened House mood; eval token; eight MCP tools; spicy chat stored `D2114`; `okay` kept that cart; better option stored `D2707` inside the earlier limits; summarize kept quantity 1; profile-conflict refusal left the cart unchanged; live ETA question called only `view_cart` and left `D2707` unchanged; website and phone Yes placed and tracking showed `PLACED`. No Groq eval was run. `npm run eval` was not re-run in this pass.

## Live demo script

Use `https://twiggy-genie-chi-seven.vercel.app`.

1. Open the site. Login is on the first screen. Skip stays available.
2. Sign in with `demo@twiggy.local` / `twiggy-demo`. Confirm House mood, not Jain.
3. Open Chat and tap the example prompt, or ask: `order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian`.
4. Confirm the dish card is veg, spicy, no peanut, quantity 1, total ≤ ₹300, scored ETA ≤ 30. A leftover demo cart is replaced, not stacked. The live isolated run stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20. Show map proof on that dish card: kitchen 12 min, road 3.79 km, road 8 min, expected delivery 20 min, scored ETA 20 min, both pins, and the OpenStreetMap link. The chat reply stayed two short sentences.
5. Optional: type `okay`. The live cart stayed `D2114` and Genie asked for Yes.
6. Ask: `better option`. Confirm the new dish is still spicy, veg, no peanut, under ₹300, ETA ≤ 30, quantity 1. The live run stored `D2707` Pani Puri (Regular), ₹92, scored ETA 23.
7. Ask: `summarize`. Quantity must stay 1.
8. Ask `how long will this delivery take?`. The live cart should stay on the same dish, quantity, total, and scored ETA, and the dish card should still hold map proof. The live reply was `1× Pani Puri (Regular) from Urban Junction 109, ₹92, scored ETA 23 min. Proof is on the dish card.`
9. Optional refusal: ask `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish`. The table should refuse and leave the cart unchanged.
10. Press **Yes**, or type `yes`.
11. Show the order-placed screen, then tracking. A live website retest after **Yes** showed `ord_a742c79550cad4fbd2361c8f` as `PLACED`, with the Mysore Masala Dosa dish card and map proof.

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

Then `get_menu` `R001`, `add_to_cart` `D0001`, `view_cart`, `preview_order`, `place_order` with that `confirmation_id`, `track_order`, and `cancel_order`. A live demo-profile run on 2026-12-26 stored `D0001` at ₹343, placed, tracked `PLACED`, and cancelled. Show that `D0010` fails for the peanut token, and `D0301` fails because `R013` is closed. MCP answers as SSE `data:` lines, not a bare JSON object.

Eval curl is the token request above. Judge with `GET /api/cart` and `GET /api/orders`, not the chat sentence.

## Known limits

- Live URL: `https://twiggy-genie-chi-seven.vercel.app`.
- Groq numbers were not measured. Live health reports `groq: false`, so live Genie uses the planner. Planner eval cost is $0 because no model ran. `npm run eval` was not re-run in this pass.
- A live re-check on 2026-12-26 showed `how long will this delivery take?` leaving the cart unchanged, with map proof still on the dish card.
- Live `okay` after the spicy preview kept `D2114` and did not place.
- After website **Yes**, tracking showed the new `PLACED` order without a reload.
- An earlier live Mumbai non-veg cart kept scored ETA 33 after the road lookup was unavailable.
- GitHub homepage is still empty. The available GitHub token returned 403 when asked to set it. The live URL is in this README.
- Intent 1’s `expect` block has no ETA flag. The 30-minute limit is a planner check, not an eval `expect`.
- G2 not done. G3 partial. Bonus not started.
- Seed and migrate read `data/*.json` and `migrations/*.sql` from disk. The current live health already shows 120 restaurants and 3000 dishes, so those files are present on the host.
- Spice, budget, and ETA are planner filters. `assertOrderable` still blocks diet, allergens, closed kitchens, and client prices.
- Screenshots in `docs/images` are from the live host after the dark gold redesign. The dish card and tracking card show road km and road minutes beside the scored ETA.
