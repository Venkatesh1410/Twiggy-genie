# Twiggy Genie

Twiggy Genie lets you order food from the website or from any AI assistant over MCP, with diet, allergy, and confirmation rules in code.

## Live demo, MCP, and eval token

The live URL is not up yet. After publish, it will be the GitHub homepage for this repo.

- Website: the live URL, once published
- MCP: `POST /mcp` with `Authorization: Bearer <token>`
- Eval token: `POST /api/eval/token`

The eight MCP tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. `place_order` needs a confirmation id from `preview_order`. Guardrails run in code on add, preview, and place. The latest planner eval is 45/45, 0 constraint violations.

## Restaurant entrance and order table

![Dusk street entrance with login still available](docs/images/street.png)

![Order table with Genie chat and cart](docs/images/table.png)

## 60-second try path

1. Open the live link. The dusk street and login card are on the first screen.
2. Sign in, then swipe up, press **Enter Twiggy**, or **Skip animation**.
3. Ask Genie for a dish, or use Menu fallback.
4. Check the cart preview: price, allergens, ETA, and total.
5. Press **Yes**, or type a plain `yes`. The order is placed only after that confirmation.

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

Date: 2026-12-23  
Commit at run time: `67668b3` plus the Genie working tree  
Model: `deterministic-planner`

| Metric | Value |
| --- | --- |
| Task success | 45/45 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 17 |
| Average latency | 113.0 ms |
| Cost | $0 |

The judge reads `GET /api/cart` and `GET /api/orders`. Groq numbers were not measured because `GROQ_API_KEY` was unset on the build machine. Full notes: [docs/EVAL.md](docs/EVAL.md).

## One real failure and the fix

The first full eval scored 44/45. Intent 1, the spicy vegetarian peanut request under ₹300, stored an empty cart because the planner treated `300` as a quantity. Intent 5 later failed because Pune has no paneer biryani and the planner never asked about a total above ₹2000.

Fixes: parse quantity only from dish counts, require intent 1 to store a safe cart at or under ₹300, fall back to a related paneer dish, and ask again when 10 plates would cross ₹2000. After that, intent 1 stored Mysore Masala Dosa at ₹272, and intent 5 asked about ₹3410 without placing.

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

```bash
curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response is `{"token":"..."}`.

```bash
TOKEN=$(curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":[],"city":"Bengaluru","budget":500}' | jq -r .token)

curl -sS -X POST "$TWIGGY_URL/mcp" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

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
GROQ_MODEL=openai/gpt-oss-120b
TOKEN_TTL_HOURS=168
CONFIRMATION_TTL_MINUTES=10
SIMULATOR_STEP_MS=20000
```

If `DATABASE_URL` is unset, local runs use PGlite. If `GROQ_API_KEY` is unset, Genie uses the deterministic planner and still calls the same tools.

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
| G3 Tracking in chat | Partial. Tracking is on the table after Yes. Status is not pushed into the chat stream. |
| Bonus | Not started. No voice, Hinglish, group link, or weather suggestions. |

## AI usage log

Cursor agents helped read the brief, write research notes, and implement auth, commerce, MCP, Genie, evals, and the dining-room UI. The scored rules were checked by running `npm test`, live `/api/chat` probes, MCP probes, the 45-case eval, and the ordering UI. Longer notes: [docs/AI_USAGE.md](docs/AI_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
