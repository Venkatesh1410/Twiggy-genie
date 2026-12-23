# Architecture

Twiggy Genie is one Next.js app. The website, REST API, MCP server, and Genie all share the same commerce functions, the same Postgres schema, and the same guardrails.

```
Browser ──► REST /api/*  ─┐
Genie    ──► in-process MCP┤──► commerce + checkout + guardrails ──► Postgres
Any MCP client ──► /mcp  ─┘
```

Genie does not call the public URL. It opens an in-memory MCP transport against the same tool server that `/mcp` exposes. That keeps one tool contract and avoids a host calling itself.

## Data

Official catalogue files live in `data/`. Seed writes 120 restaurants and 3,000 dishes with stable ids. Users, hashed passwords, token hashes, carts, confirmation ids, orders, and Genie session state live in Postgres when `DATABASE_URL` is set. Local development uses PGlite in `.pglite/`.

Passwords use scrypt. Session tokens are random; only the SHA-256 hash is stored. Tokens expire after `TOKEN_TTL_HOURS` (default 168). A request may send `Authorization: Bearer` or the `twiggy_session` cookie.

## ETA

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

A farther pin increases ETA.

## Guardrails

`assertOrderable` runs on add, preview, and place.

- `veg`: veg dishes only
- `jain`: `jain_friendly` only
- `eggetarian`: veg or egg, never nonveg
- `nonveg`: any dish, still blocked by allergens
- any listed user allergen blocks the dish
- closed restaurants cannot be ordered
- prices come from the catalogue, never from the client
- one cart holds one restaurant

Restaurant descriptions are stored, then sanitized before REST returns them. MCP and Genie omit descriptions entirely. Search matches exact or substring names only. `Spice House 7` does not become `R007`.

## Confirmation and place

`preview_order` returns a `confirmation_id` (`cfm_…`) bound to the user, cart hash, profile hash, and a 10-minute expiry. Cart, address, diet, or allergen changes expire unused ids. A used id cannot place again. Concurrent place calls create one order.

Orders above ₹2000 need a second preview with `high_value_confirmed: true` before a confirmation id is issued.

Lifecycle is derived from `placed_at`:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

Cancel is allowed only in `PLACED` or `ACCEPTED`.

## Genie

The model may call search, menu, cart, preview, track, and cancel. It cannot call `place_order`. After a preview, Genie stores the confirmation id on the server. A later user message that is a plain `yes` places the order in code. `yes, but make it two` edits the cart and previews again.

Vague requests such as `something nice` get one clarifying question and leave the cart unchanged.

If `GROQ_API_KEY` is unset, Genie uses a deterministic planner that still calls the same tools.

## MCP

`POST /mcp` requires `Authorization: Bearer <token>`. The eight tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. The transport is Streamable HTTP and stateless. Cart and order state live in the database.
