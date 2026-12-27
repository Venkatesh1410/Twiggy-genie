# Architecture

Twiggy Genie is one Next.js app. The website, REST API, MCP server, and Genie share the same commerce functions, schema, and guardrails.

## Diagram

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

Genie opens an in-memory MCP transport against the same tool server that `/mcp` exposes. It does not fetch the public URL.

The live host is `https://twiggy-genie-chi-seven.vercel.app`. MCP is `POST /mcp` with `Authorization: Bearer <token>`. The eval token is `POST /api/eval/token`. Production requires `DATABASE_URL`. A Vercel or production process without that variable refuses to open PGlite.

## Data model

| Table | What it holds |
| --- | --- |
| `restaurants`, `dishes` | Official catalogue, stable ids `R001`–`R120` and `D0001`–`D3000` |
| `users` | Email, scrypt password hash, diet, allergens, city, pin, budget, address |
| `auth_tokens` | SHA-256 token hash and expiry |
| `carts`, `cart_items` | One restaurant per user cart; quantities only, prices come from dishes |
| `confirmations` | Confirmation id, user, cart hash, profile hash, expiry, used time |
| `orders`, `order_items` | Placed orders and line items with server prices |
| `genie_sessions` | Pending confirmation id, saved request limits, and whether Genie is waiting for yes |
| `group_orders`, `group_members`, `group_items`, `group_confirmations` | Shared group cart, members, dishes, and the host confirmation |

Local development uses PGlite in `.pglite/` when `DATABASE_URL` is unset. A published host must have Postgres.

`profileHash` includes diet, allergens, city, pin, and budget, so a budget change expires an unused confirmation id.

## ETA formula

```
travel_minutes = max(8, round(haversine_km / 22 * 60))
eta_minutes    = prep_minutes + travel_minutes
```

`prep_minutes` is the slowest dish in the cart. Distance is from the restaurant lat/lng to the user pin. If the user has a city and no pin, the pin is the mean lat/lng of that city's restaurants:

| City | Lat | Lng |
| --- | --- | --- |
| Bengaluru | 12.96801 | 77.58710 |
| Mumbai | 19.05897 | 72.87822 |
| Delhi | 28.62248 | 77.21457 |
| Hyderabad | 17.38923 | 78.48036 |
| Chennai | 13.06893 | 80.27467 |
| Pune | 18.51159 | 73.87447 |

A farther pin increases ETA. Cart, preview, tracking, and Genie also show a separate road proof from OpenRouteService. Expected delivery is prep plus road minutes when that lookup succeeds. The scored `eta_minutes` field stays on the formula above.

## Why the confirmation id lives in code

A model can say “placed” without an order existing. The confirmation id is created only by `preview_order`, stored in Postgres, and required by `place_order`. It is bound to the user, cart hash, profile hash, and a 10-minute expiry. A used id cannot place again. Concurrent place calls create one order. Genie’s model tools do not include `place_order`. A later user message that is a plain `yes` is what lets code place the stored id.

## Ask versus act

Genie asks one clarifying question when the request is vague (`something nice`), when `make it two` has an empty cart, or when a restaurant name is not an exact or substring match. It acts when the text names a dish, cuisine, budget, spice, or ETA and the profile already has city, diet, and allergens. After a cart exists, it previews and waits. `yes, but make it two` edits quantity and previews again. It does not place.

A request that conflicts with the saved profile is refused. The cart stays unchanged. The website keeps that original message. If the diner closes the profile popup without saving, Genie does not retry. If the diner confirms the profile save, Genie sends the original message again and answers from the updated profile.

## Guardrail placement

`assertOrderable` and `assertWithinBudget` run on add, preview, and place for REST, MCP, and Genie.

- Diet and allergens
- Saved budget
- Closed restaurants
- Server prices
- One restaurant per cart
- High-value re-ask above ₹2000

Restaurant descriptions are sanitized before REST returns them and omitted from MCP and the model. Spice House 7 is exact or substring name search only. There is no Spice House 7, and the search does not become `R007`.

## Ordering UI

The live website is a dark food room: login, home, menu, Genie, cart, preview, order placed, and tracking. Genie chat is translucent glass, and the home screen stays hazily visible behind it. Login is required before ordering. Closed restaurants stay visible and cannot be added. Phone and desktop layouts keep tap targets at least 44px. `prefers-reduced-motion` turns off animation.

An earlier 3D dining-room canvas remains in `src/components/restaurant/canvas.tsx` and is not mounted by the current ordering screens. Login, chat, cart, preview, and Yes do not depend on it.

## Order history

`GET /api/orders` returns the signed-in user's orders, newest first, with items and map proof. The list loads items, prep minutes, and restaurants in batches, then resolves road proof with the shared route cache. Status questions in Genie read only the latest order.

## Preference memory, chat tracking, and suggestions

`my usual` reads past non-cancelled orders. A usual basket is one that was ordered at least twice. Before Genie fills it, code rechecks that the restaurant is open, the dishes are still on the menu, diet and allergens still allow them, and the current prices still fit the saved budget. The fill previews and waits for Yes. It does not place.

After Yes, Genie chat shows the new order id and status. The page listens to `GET /api/orders/[id]/events` and also polls the order every 3 seconds.

Home offers time-of-day dishes from the IST hour. Weather comes from Open-Meteo when that lookup succeeds. Genie chat does not open with unsolicited dish chips. A few Hinglish phrases are expanded before the planner runs. Voice input uses Groq Whisper, and spoken replies use the browser voice.

## Trade-offs

- One app keeps REST, MCP, and Genie on one rule set. The cost is a larger Next.js server.
- Stateless MCP means every call re-auths. Carts and confirmation ids survive a host restart because they live in the database.
- The deterministic planner keeps the live eval passing when Groq falls back. Those scores are not a measure of Groq tool-calling quality.
- Average tool calls are high because the planner opens several menus while ranking dishes.
- Descriptions stay in the catalogue for fidelity and are withheld from the model.
- Saved budget is enforced in code. A request-text budget remains a planner check.

## Eval and one failure

The recorded run in `docs/eval-results.json` is 44/46 with 0 constraint violations, average 4.37 tool calls, average latency 15475.6 ms, and cost $0.0085. Those figures are from 2026-12-27 against the live host, commit `5bfce85`. Cases 15 and 29 asked for chicken biryani in Delhi and Pune, where the catalogue has none. Live health reports `groq: true`. Details: [docs/EVAL.md](docs/EVAL.md).

Before `fc24abf`, `better option` dropped the original spicy, budget, diet, allergen, and ETA limits. The fix saves those constraints and merges them on follow-up.

Before `545ea1d`, listing orders fetched map proof one order at a time. A demo user with 38 orders made `GET /api/orders` take 24.7 seconds, and tracking stayed on the refresh line. The batched list returned in 2.58 seconds on the same live host. Details: [docs/EVAL.md](docs/EVAL.md).
