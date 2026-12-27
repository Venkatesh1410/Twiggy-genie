# Architecture

Twiggy Genie is one Next.js app. A diner can order from the website, a REST client, Genie chat, or any MCP client. Those four paths share one commerce core, one catalogue, and the same guardrails. The model may search and fill a cart. Code issues the confirmation id, and a plain `yes` is what lets the server place the order.

## Contents

- [System diagram](#system-diagram)
- [Request flow](#request-flow)
- [Confirmation sequence](#confirmation-sequence)
- [Profile-conflict sequence](#profile-conflict-sequence)
- [Data model](#data-model)
- [ETA and road proof](#eta-and-road-proof)
- [Guardrail placement](#guardrail-placement)
- [Genie ask versus act](#genie-ask-versus-act)
- [Trade-offs, eval, and failures](#trade-offs-eval-and-failures)
- [Where to go next](#where-to-go-next)

## System diagram

```mermaid
flowchart LR
  Browser[Website] --> REST["REST /api"]
  Genie[Genie chat] --> Local[In-process MCP]
  Client[Any MCP client] --> Http["POST /mcp"]
  REST --> Core[Commerce and guardrails]
  Local --> Core
  Http --> Core
  Core --> DB[(Postgres or local PGlite)]
```

The live host is the [Twiggy Genie site](https://twiggy-genie-chi-seven.vercel.app). MCP is [`POST /mcp`](https://twiggy-genie-chi-seven.vercel.app/mcp) with a bearer token. Eval tokens come from [`POST /api/eval/token`](https://twiggy-genie-chi-seven.vercel.app/api/eval/token). Production requires `DATABASE_URL`. A production process without that variable refuses to open PGlite.

Tool registration lives in [`src/lib/mcp-server.ts`](src/lib/mcp-server.ts). The HTTP entry is [`src/app/mcp/route.ts`](src/app/mcp/route.ts).

## Request flow

```mermaid
flowchart TD
  Browser[Browser website] --> REST[REST /api]
  Genie[Genie chat] --> Local[In-process MCP tools]
  Client[External MCP client] --> Http[POST /mcp]
  REST --> Core[Shared commerce core]
  Local --> Core
  Http --> Core
  Core --> DB[(Postgres or PGlite)]
```

1. The browser signs in and calls REST routes under [`src/app/api/`](src/app/api/).
2. Genie chat posts to [`src/app/api/chat/route.ts`](src/app/api/chat/route.ts). [`src/lib/genie.ts`](src/lib/genie.ts) opens an in-memory MCP transport against the same tool server.
3. An external MCP client posts to `/mcp` with a bearer token.
4. REST, Genie, and MCP all call [`src/lib/commerce.ts`](src/lib/commerce.ts) and [`src/lib/checkout.ts`](src/lib/checkout.ts).
5. Carts, confirmation ids, and orders live in Postgres on the published host, or in local PGlite when `DATABASE_URL` is unset.

## Confirmation sequence

```mermaid
sequenceDiagram
  participant Diner
  participant Genie
  participant Core
  Diner->>Genie: spicy vegetarian request
  Genie->>Core: search, menu, add_to_cart
  Genie->>Core: preview_order
  Core-->>Genie: cfm_ confirmation id
  Genie-->>Diner: dish card waits for Yes
  Diner->>Genie: yes
  Genie->>Core: place_order with unused id
  Core-->>Diner: order placed
```

`preview_order` creates a `cfm_…` id in [`src/lib/checkout.ts`](src/lib/checkout.ts). The id is bound to the user, cart hash, profile hash, and a 10-minute expiry. `place_order` requires that unused id. A reused id, another user's id, an expired id, or a cart changed after preview fails. Concurrent place calls create one order.

Orders above ₹2000 need a second preview with `high_value_confirmed` before an id is issued.

Genie's model tools do not include `place_order`. [`src/lib/genie-tools.ts`](src/lib/genie-tools.ts) blocks that tool unless the server sets `allowPlaceOrder`. A later user message that is a plain `yes` is what lets code place the stored id. On the website, dish-card **Yes** opens Confirm, and Confirm **Yes** places.

## Profile-conflict sequence

```mermaid
sequenceDiagram
  participant Diner
  participant Chat
  participant Profile
  Diner->>Chat: under 400 nonveg
  Chat-->>Diner: refuse and keep the original message
  Chat->>Profile: open the profile popup
  alt Dismiss without save
    Diner->>Profile: Dismiss
    Profile-->>Chat: no retry
  else Confirmed save
    Diner->>Profile: Save
    Profile->>Chat: retry the original message
    Chat-->>Diner: answer from the updated profile and wait for Yes
  end
```

A request that conflicts with the saved profile is refused. The cart stays unchanged. The website keeps that original message in [`src/components/twiggy-app.tsx`](src/components/twiggy-app.tsx). If the diner closes the profile popup without saving, Genie does not retry. If the diner confirms the profile save, Genie sends the original message again and still waits for Yes.

## Data model

| Table | What it holds | Schema or seed |
| --- | --- | --- |
| `restaurants`, `dishes` | Official catalogue, stable ids `R001`–`R120` and `D0001`–`D3000` | [`migrations/001_init.sql`](migrations/001_init.sql), [`src/lib/seed.ts`](src/lib/seed.ts) |
| `users` | Email, scrypt password hash, diet, allergens, city, pin, budget, address | [`migrations/001_init.sql`](migrations/001_init.sql) |
| `auth_tokens` | SHA-256 token hash and expiry | [`migrations/001_init.sql`](migrations/001_init.sql) |
| `carts`, `cart_items` | One restaurant per user cart; quantities only, prices come from dishes | [`migrations/001_init.sql`](migrations/001_init.sql) |
| `confirmations` | Confirmation id, user, cart hash, profile hash, expiry, used time | [`migrations/001_init.sql`](migrations/001_init.sql) |
| `orders`, `order_items` | Placed orders and line items with server prices | [`migrations/001_init.sql`](migrations/001_init.sql) |
| `genie_sessions` | Pending confirmation id, saved request limits, and whether Genie is waiting for yes | [`migrations/002_genie.sql`](migrations/002_genie.sql) |
| Constraint columns | Saved budget and related profile limits | [`migrations/003_constraints.sql`](migrations/003_constraints.sql) |
| `group_orders`, `group_members`, `group_items`, `group_confirmations` | Shared group cart, members, dishes, and the host confirmation | [`migrations/004_group_orders.sql`](migrations/004_group_orders.sql) |

`profileHash` includes diet, allergens, city, pin, and budget, so a budget change expires an unused confirmation id.

## ETA and road proof

Search, the 30-minute check, and evals keep the scored ETA in [`src/lib/eta.ts`](src/lib/eta.ts):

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

A farther pin increases that scored ETA. Cart, preview, tracking, and the dish card also show a separate road proof from [`src/lib/map-proof.ts`](src/lib/map-proof.ts). Road proof is display-only. When the lookup succeeds, expected delivery is prep plus road minutes. The scored `eta_minutes` field stays on the Haversine formula above.

## Guardrail placement

`assertOrderable` and `assertWithinBudget` in [`src/lib/guardrails.ts`](src/lib/guardrails.ts) run on add, preview, and place for REST, MCP, and Genie.

- Diet and allergens
- Saved budget
- Closed restaurants
- Server prices
- One restaurant per cart
- High-value re-ask above ₹2000 in [`src/lib/checkout.ts`](src/lib/checkout.ts)

Restaurant descriptions are sanitized in [`src/lib/sanitize.ts`](src/lib/sanitize.ts) before REST returns them, and they are omitted from MCP and the model. Spice House 7 is exact or substring name search only.

## Genie ask versus act

Genie asks one clarifying question when the request is vague (`something nice`), when `make it two` has an empty cart, or when a restaurant name is not an exact or substring match. It acts when the text names a dish, cuisine, budget, spice, or ETA and the profile already has city, diet, and allergens. After a cart exists, it previews and waits. `yes, but make it two` edits quantity and previews again. It does not place.

A city change from chat asks permission first. The saved city stays until the diner confirms. That policy lives in [`src/lib/genie-policy.ts`](src/lib/genie-policy.ts).

Hinglish phrases are expanded in [`src/lib/hinglish.ts`](src/lib/hinglish.ts) before the planner runs. Voice input uses Groq Whisper in [`src/lib/voice.ts`](src/lib/voice.ts), and spoken replies use the browser voice. Group orders live in [`src/lib/group-orders.ts`](src/lib/group-orders.ts): friends add dishes, and only the host can preview and confirm with Yes. Home suggestions come from [`src/lib/suggestions.ts`](src/lib/suggestions.ts) and stay inside the saved diet, allergens, and budget. Usual-order memory lives in [`src/lib/preferences.ts`](src/lib/preferences.ts) and still waits for Yes.

The planner is [`src/lib/genie-planner.ts`](src/lib/genie-planner.ts). Optional Groq tool calling is [`src/lib/genie-llm.ts`](src/lib/genie-llm.ts).

## Trade-offs, eval, and failures

- One app keeps REST, MCP, and Genie on one rule set. The cost is a larger Next.js server.
- Stateless MCP means every call re-auths. Carts and confirmation ids survive a host restart because they live in the database.
- The deterministic planner keeps the live eval passing when Groq falls back. Those scores measure the live ordering path, including that fallback.
- Average tool calls are high because the planner opens several menus while ranking dishes.
- Descriptions stay in the catalogue for fidelity and are withheld from the model.
- Saved budget is enforced in code. A request-text budget remains a planner check.

The recorded run in [`docs/eval-results.json`](docs/eval-results.json) is 44/46 with 0 constraint violations, average 4.37 tool calls, average latency 15475.6 ms, and cost $0.0085. Those figures are from 2026-12-27 against the live host, commit `5bfce85`. Cases 15 and 29 asked for chicken biryani in Delhi and Pune, where the catalogue has none. Details: [docs/EVAL.md](docs/EVAL.md).

Before [`fc24abf`](https://github.com/Venkatesh1410/Twiggy-genie/commit/fc24abf), `better option` dropped the original spicy, budget, diet, allergen, and ETA limits. The fix saves those constraints and merges them on follow-up. See [docs/EVAL.md](docs/EVAL.md).

Before [`545ea1d`](https://github.com/Venkatesh1410/Twiggy-genie/commit/545ea1d), listing orders fetched map proof one order at a time. A demo user with 38 orders made `GET /api/orders` take 24.7 seconds, and tracking stayed on the refresh line. The batched list returned in 2.58 seconds on the same live host. See [docs/EVAL.md](docs/EVAL.md).

## Where to go next

- [README.md](README.md)
- [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md)
- [Live site](https://twiggy-genie-chi-seven.vercel.app)
