# Genie eval (M6)

These measured numbers were written by `npm run eval` on 2026-12-26.

Date in the eval file: 2026-12-26T06:59:01.724Z  
Commit recorded in the eval file: `0002c0a` plus the leftover-cart replacement fix  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `http://127.0.0.1:43147`

LLM evals: not run. Live `GET /api/health` on 2026-12-26 returned `groq: false`, so live Genie uses the deterministic planner. That planner still calls the same in-process MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`) and follows the ask-versus-act policy. Cost is therefore `$0`. If Groq is available later, Genie uses tool calling with `openai/gpt-oss-120b`. These planner numbers were not re-run in this pass. `npm run eval` was not executed here, so no new eval scores are recorded.

The published app should use `GROQ_API_KEY` when the host binds it. No secret is hardcoded.

The live host is `https://twiggy-genie-chi-seven.vercel.app`.

## What was run

`EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval`

- All 40 intents from `data/intents.json`
- Five extra multi-turn cases: `something nice`, `make it two` with an empty cart, `Spice House 7`, preview then plain `yes`, and `yes, but make it two`
- Each case created a fresh user with `POST /api/eval/token`, sent the text to `POST /api/chat`, then judged the stored cart (`GET /api/cart`) and stored orders (`GET /api/orders`)
- HTTP errors fail the script immediately. Stream `error` events also fail the script. Errors are not counted as passes.

Raw output: `docs/eval-results.json`

`npm run eval` now exits 1 when any case fails or any constraint violation is recorded. The script records the model and fallback from each chat `done` event.

## Measured results

| Metric | Value |
| --- | --- |
| Cases | 45 |
| Passed | 45 |
| Task success | 45/45 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 3.91 |
| Average latency | 4505.2 ms |
| Total cost | $0 (planner fallback) |

These numbers come from `docs/eval-results.json` (`average_tool_calls`: `3.911111111111111`, `average_latency_ms`: `4505.222222222223`, `total_cost_usd`: `0`). They are planner numbers, not Groq numbers. Latency is higher than the older local PGlite run because this eval talked to Neon.

## Metrics to report after the coordinator re-runs eval

After `npm run eval`, copy these fields from the new `docs/eval-results.json`:

| Metric | JSON field |
| --- | --- |
| Task success | `task_success` and `passed` / `cases` |
| Constraint violations | `constraint_violations` |
| Average tool calls | `average_tool_calls` |
| Average latency | `average_latency_ms` |
| Cost | `total_cost_usd` |

Also record `date`, `commit`, `model`, `fallback`, and `base_url`. If that run used Groq, report the Groq model name and the measured cost. If live health still reports `groq: false`, keep saying Groq numbers were not measured.

Suggested commands after deploy:

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"
EVAL_BASE_URL="$TWIGGY_URL" npm run eval
```

Local re-run:

```bash
EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval
```

## Live eval token and MCP checks

Eval token:

```bash
export TWIGGY_URL="https://twiggy-genie-chi-seven.vercel.app"

curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

MCP list:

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

The live host must list `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.

On 2026-12-26, the same two requests against live `https://twiggy-genie-chi-seven.vercel.app` returned a token and those eight tool names. A later live probe the same day called all eight tools on a Bengaluru vegetarian peanut-allergy budget 400 token: `search_restaurants` returned 18 kitchens, `get_menu` `R001` returned 25 dishes, `add_to_cart` stored `D0001` at ₹343, `view_cart` kept that cart, `preview_order` issued a confirmation id, `place_order` created a `PLACED` order, `track_order` returned `PLACED`, and `cancel_order` returned `CANCELLED`.

This pass did not rerun `npm run eval`. Live `/api/chat` observations, which are not eval scores:

- Demo spicy request stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20. Reply: `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.`
- Profile conflict `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` left that cart unchanged.
- `i want anon veg food` and `i want a non veg food` were refused on the vegetarian profile.
- Mumbai non-veg fish-allergy budget 300 stored `D1677` Mutton Biryani, ₹184, scored ETA 33, with no fish. The reply matched the cart. Road lookup on that cart was unavailable.
- `spicy vegetarian under 300 and 30 minutes`, then `better option`, then `summarize` kept quantity 1. Better option stored `D1815` Kadai Paneer (Regular), ₹272, scored ETA 25.
- `how long will this delivery take?` left that cart unchanged. Map proof stayed on the cart.

## One real failure and the fix

Before commit `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits.

Fix in `fc24abf`: save those constraints on `genie_sessions`, merge them on follow-up, keep spice at 3 or higher, and do not raise quantity.

Git does not contain a 44/45 eval artifact. Every committed `docs/eval-results.json` is 45/45. The current intent 1 case stored cart total ₹272 from `R085` and placed no order.

## How to read a pass

A pass means the stored cart and orders satisfied the intent `expect` flags: diet, allergen, max total, no order before yes, clarifying question, refuse-or-alternative, high-value re-ask, and no `R007` substitution for Spice House 7.

Limits of this judge:

- Jain `diet_ok` requires every stored item to have `jain_friendly: true`.
- If a city has no matching dish, an empty cart plus a safe alternative offer counts as success for refuse-or-alternative and confirm-before-order intents.
- Multi-turn `preview then yes` did store one order. `yes, but make it two` stored quantity 2 and no order.
- Average tool calls fell to 3.91 after the planner was capped at one search and at most three menus.
- Intent 1’s `expect` block still has no ETA flag. The 30-minute limit is a planner check, not an eval `expect`.

## Fallback

This eval did not measure LLM tool-calling quality, token cost, or model refusals. Live health currently reports `groq: false`. Re-run `npm run eval` with Groq available to replace these planner numbers. This pass did not rerun the eval script and does not invent a new eval run or new scores.
