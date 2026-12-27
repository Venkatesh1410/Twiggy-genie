# Twiggy Genie

Twiggy Genie lets a diner order food from the website or from any MCP client, and it places an order only after Yes.

[![Live demo](https://img.shields.io/badge/Live_demo-open-2ea44f)](https://twiggy-genie-chi-seven.vercel.app)
[![MCP](https://img.shields.io/badge/MCP-8_tools-1f6feb)](https://twiggy-genie-chi-seven.vercel.app/mcp)
[![Eval 44/46](https://img.shields.io/badge/Eval-44%2F46-d97706)](docs/EVAL.md)
[![Tests](https://img.shields.io/badge/Tests-113%2F113-2ea44f)](#local-setup)
[![License](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

- [Live site](https://twiggy-genie-chi-seven.vercel.app)
- [Health](https://twiggy-genie-chi-seven.vercel.app/api/health)
- [MCP](https://twiggy-genie-chi-seven.vercel.app/mcp)
- [Architecture](ARCHITECTURE.md)
- [Eval notes](docs/EVAL.md)
- [Walkthrough](docs/WALKTHROUGH.md)
- [AI usage](docs/AI_USAGE.md)

## Contents

- [Try it in 60 seconds](#try-it-in-60-seconds)
- [Screenshots](#screenshots)
- [What it is](#what-it-is)
- [Architecture](#architecture)
- [MCP tools](#mcp-tools)
- [Guardrails](#guardrails)
- [Copy-paste checks](#copy-paste-checks)
- [Eval results](#eval-results)
- [Failures and fixes](#failures-and-fixes)
- [Local setup](#local-setup)
- [Docs](#docs)
- [License](#license)

![Twiggy Genie entrance with demo login on the dark food room](docs/images/entrance-live.png)

## Try it in 60 seconds

1. Open the [live site](https://twiggy-genie-chi-seven.vercel.app).
2. Press **Demo login**.
3. Confirm the header chip reads `Bengaluru · Add address`.
4. Open **Genie** and ask: `order something spicy under 300 that arrives in 30 minutes, no peanuts, I'm vegetarian`.
5. Check the dish card, then press **Yes**.
6. Press **Yes** again on Confirm. Tracking starts after that second Yes.

| Field | Value |
| --- | --- |
| Email | `demo@twiggy.local` |
| Password | `twiggy-demo` |
| Profile | vegetarian, peanut allergy, Bengaluru, budget ₹400 |

A fresh signup also works. If the demo cart already holds a plate, sign up a new diner before the spicy request.

## Screenshots

These PNGs were captured from the live host on 2026-12-27 at desktop width, plus one phone-width home screen.

<table>
  <tr>
    <td><img src="docs/images/entrance-live.png" alt="Entrance and login" /><br />Entrance and login</td>
    <td><img src="docs/images/home-live.png" alt="Home with Bengaluru location chip" /><br />Home with location chip</td>
  </tr>
  <tr>
    <td><img src="docs/images/genie-live.png" alt="Glass Genie chat over the hazed home screen" /><br />Glass Genie chat</td>
    <td><img src="docs/images/dish-card-live.png" alt="Dish card waiting for Yes" /><br />Dish card waiting for Yes</td>
  </tr>
  <tr>
    <td><img src="docs/images/preview-live.png" alt="Confirm screen with scored ETA and road proof" /><br />Preview</td>
    <td><img src="docs/images/placed-live.png" alt="Order placed ticket" /><br />Order placed</td>
  </tr>
  <tr>
    <td><img src="docs/images/tracking-live.png" alt="Tracking ticket at Placed" /><br />Tracking</td>
    <td><img src="docs/images/profile-retry-live.png" alt="Profile conflict popup after a non-veg request" /><br />Profile-conflict popup</td>
  </tr>
  <tr>
    <td><img src="docs/images/home-phone-live.png" alt="Home screen at phone width" /><br />Phone-width home</td>
    <td></td>
  </tr>
</table>

## What it is

Twiggy Genie is one Next.js app with four faces: the website, the REST API, the MCP server, and Genie chat. All four share one commerce core, one catalogue, and the same guardrails.

The website is the dining room. REST serves that website. MCP lets any assistant search, fill a cart, preview, place, track, or cancel. Genie uses those same tools in process. The model may fill a cart. Code places the order after a plain `yes`.

## Architecture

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

Genie talks to the same tool server that `/mcp` exposes. It does not fetch the public URL. Full story, sequences, and file links: [ARCHITECTURE.md](ARCHITECTURE.md).

## MCP tools

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Find restaurants by exact or substring name, city, cuisine, diet, price, rating, ETA, and open status. |
| `get_menu` | Return one restaurant menu with stable dish ids. |
| `add_to_cart` | Add a dish by id. Diet, allergens, closed kitchens, and server prices are enforced. |
| `view_cart` | Return the signed-in cart with server prices. |
| `preview_order` | Recheck the cart and issue a `cfm_…` confirmation id. |
| `place_order` | Place the previewed cart with that unused confirmation id. |
| `track_order` | Return one order owned by the signed-in user. |
| `cancel_order` | Cancel an order while it is still `PLACED` or `ACCEPTED`. |

Confirmation flow:

1. Mint a token with the [eval token endpoint](https://twiggy-genie-chi-seven.vercel.app/api/eval/token).
2. Call [MCP](https://twiggy-genie-chi-seven.vercel.app/mcp) with `Authorization: Bearer <token>` and `Accept: application/json, text/event-stream`.
3. Search, read a menu, and add by dish id.
4. `preview_order` returns a `cfm_…` id bound to that user, cart hash, profile hash, and a 10-minute expiry.
5. `place_order` succeeds only with that unused id. A reused id, another user's id, or a cart changed after preview fails.
6. Orders above ₹2000 need a second preview with `high_value_confirmed` before an id is issued.
7. On the website, dish-card **Yes** opens Confirm, and Confirm **Yes** places. In chat, a plain `yes` places the stored id in code.

## Guardrails

| Rule | Where it runs |
| --- | --- |
| Diet and allergens | [`src/lib/guardrails.ts`](src/lib/guardrails.ts) on add, preview, and place |
| Saved budget | [`src/lib/guardrails.ts`](src/lib/guardrails.ts) `assertWithinBudget` |
| Closed restaurants | Same gate; `is_open: false` wins |
| Server prices | Cart totals ignore any client price |
| Confirmation id | [`src/lib/checkout.ts`](src/lib/checkout.ts): `preview_order` issues it, `place_order` requires it |
| Cart, address, diet, allergen, or budget change | Unused confirmation ids expire |
| Above ₹2000 | Second preview with `high_value_confirmed` |
| Restaurant descriptions | [`src/lib/sanitize.ts`](src/lib/sanitize.ts) for REST; omitted from MCP and the model |
| Spice House 7 | Exact or substring name search only |
| City change from chat | Permission question first; saved city stays until confirmation |
| Profile conflict | Original message is kept. Dismiss without save does not retry. A confirmed save retries the original message and still waits for Yes. |

## Copy-paste checks

Local setup:

```bash
npm install
npm run dev
```

The local server listens on `http://127.0.0.1:43147`.

Demo login:

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"demo@twiggy.local","password":"twiggy-demo"}' | jq -r .token)

curl -sS "$TWIGGY_URL/api/me" -H "authorization: Bearer $TOKEN"
```

Eval token:

```bash
curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response is `{"token":"..."}`. That [eval token URL](https://twiggy-genie-chi-seven.vercel.app/api/eval/token) is `POST /api/eval/token`.

MCP `tools/list`:

```bash
TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/mcp" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Spicy chat, then yes:

```bash
TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":400}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"order something spicy under 300 that arrives in 30 minutes, no peanuts, I'\''m vegetarian"}'

curl -sS -X POST "$TWIGGY_URL/api/chat" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: text/event-stream, application/json" \
  -d '{"message":"yes"}'
```

Longer curl notes live in [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

## Eval results

These numbers are the committed [docs/eval-results.json](docs/eval-results.json) from the live host on 2026-12-27, commit `5bfce85`.

| Metric | Value |
| --- | --- |
| Task success | 44/46 = 0.96 |
| Constraint violations | 0 |
| Average tool calls | 4.37 |
| Average latency | 15475.6 ms |
| Cost | $0.0085 |
| Model | `deterministic-planner` |
| Fallback | `true` |

Cases 15 and 29 asked for chicken biryani in Delhi and Pune. The catalogue has no chicken biryani in those two cities, and both cases stored an empty cart. Method and limits: [docs/EVAL.md](docs/EVAL.md).

## Failures and fixes

Before [`fc24abf`](https://github.com/Venkatesh1410/Twiggy-genie/commit/fc24abf), `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits. The fix saves those constraints on `genie_sessions` and merges them on follow-up.

Before [`545ea1d`](https://github.com/Venkatesh1410/Twiggy-genie/commit/545ea1d), `GET /api/orders` loaded map proof one order at a time. A demo user with 38 orders made that list take 24.7 seconds, and tracking stayed on the refresh line. The batched list returned in 2.58 seconds on the same live host.

[`ab48e8b`](https://github.com/Venkatesh1410/Twiggy-genie/commit/ab48e8b) keeps the original Genie message when a request conflicts with the saved profile. Dismiss without save does not retry. A confirmed save retries the original message and still waits for Yes.

Longer audit notes: [docs/AUDIT.md](docs/AUDIT.md).

## Local setup

```bash
npm install
npm run dev
npm test
EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval
```

Copy [`.env.example`](.env.example). Values stay empty in git.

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

Test login:

| Field | Value |
| --- | --- |
| Email | `demo@twiggy.local` |
| Password | `twiggy-demo` |
| Profile | vegetarian, peanut allergy, Bengaluru, budget ₹400 |

Search, the 30-minute check, and evals keep the scored ETA:

```
travel_minutes = max(8, round(haversine_km / 22 * 60))
eta_minutes    = prep_minutes + travel_minutes
```

Road proof is display-only. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — system story, diagrams, ETA, guardrails
- [docs/README.md](docs/README.md) — docs index
- [docs/EVAL.md](docs/EVAL.md) — eval method and 44/46 result
- [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) — demo script and likely questions
- [docs/AI_USAGE.md](docs/AI_USAGE.md) — what the agents wrote and what was checked
- [docs/AUDIT.md](docs/AUDIT.md) — live-probe notes moved out of this README
- [docs/RESEARCH.md](docs/RESEARCH.md) — brief and dataset notes
- [docs/eval-results.json](docs/eval-results.json) — stored eval output

## License

MIT. See [LICENSE](LICENSE). The India AI Open catalogue and sample intents stay under the competition dataset terms.
