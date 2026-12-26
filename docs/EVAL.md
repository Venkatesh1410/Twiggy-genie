# Genie eval (M6)

These measured numbers were written by `npm run eval` on 2026-12-26.

Date in the eval file: 2026-12-26T17:41:32.156Z  
Commit recorded in the eval file: `545ea1d`  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `http://127.0.0.1:43147`

LLM evals: not run. Live `GET /api/health` on 2026-12-26 returned `groq: false`, so live Genie uses the deterministic planner. That planner still calls the same in-process MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`) and follows the ask-versus-act policy. Cost is therefore `$0`. If Groq is available later, Genie uses tool calling with `openai/gpt-oss-120b`.

The published app should use `GROQ_API_KEY` when the host binds it. No secret is hardcoded.

The live host is `https://twiggy-genie-chi-seven.vercel.app`.

## What was run

`EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval`

- All 40 intents from `data/intents.json`
- Six extra multi-turn cases: `something nice`, `make it two` with an empty cart, `Spice House 7`, preview then plain `yes`, `yes, but make it two`, and the ₹2000 re-ask
- Each case created a fresh user with `POST /api/eval/token`, sent the text to `POST /api/chat`, then judged the stored cart (`GET /api/cart`) and stored orders (`GET /api/orders`)
- HTTP errors fail the script immediately. Stream `error` events also fail the script. Errors are not counted as passes.

Raw output: `docs/eval-results.json`

`npm run eval` exits 1 when any case fails or any constraint violation is recorded. The script records the model and fallback from each chat `done` event.

## Measured results

| Metric | Value |
| --- | --- |
| Cases | 46 |
| Passed | 46 |
| Task success | 46/46 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 4.11 |
| Average latency | 4940.0 ms |
| Total cost | $0 (planner fallback) |

These numbers come from `docs/eval-results.json` (`average_tool_calls`: `4.108695652173913`, `average_latency_ms`: `4939.95652173913`, `total_cost_usd`: `0`). They are planner numbers, not Groq numbers.

Intent 1 stored cart total ₹272 from `R085` and placed no order. The high-value re-ask stored cart total ₹2770, asked, and placed no order. Preview then plain `yes` stored one order.

## Metrics to report after a re-run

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

This pass did not run the eval against the live host. Live `/api/chat` observations are recorded in the README and are not a substitute for these scores.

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

On 2026-12-26, after commit `545ea1d`, those two requests against live `https://twiggy-genie-chi-seven.vercel.app` returned a token and those eight tool names. A same-day live probe called the order path: `add_to_cart` stored `D0001`, `preview_order` issued a confirmation id, `place_order` created `ord_4e0cd0a1d5d7263c16f57671` as `PLACED`, `track_order` returned `PLACED`, and `cancel_order` returned `CANCELLED`. Reusing the confirmation id failed. A budget-300 token could not add `D0001` at ₹343. A peanut token could not add `D0010`. `D0301` failed because `R013` is closed.

## Live chat observations

These are live website and `/api/chat` observations from 2026-12-26. They are not eval scores.

- Demo spicy request stored `D2114` Mysore Masala Dosa (Regular), ₹272, scored ETA 20. Reply: `Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, vegetarian, no peanuts, spicy. Total ₹272, scored ETA 20 min; Reply yes to place.`
- `better option` stored `D2707` Pani Puri (Regular), ₹92, spice 3, scored ETA 23, quantity 1.
- `summarize` kept that cart.
- Profile conflict `help me with a lunch in mumbai under 300...i am non vegetarian but am allergic to fish` left the spicy cart unchanged.
- Spice House 7 used the catalogue refusal and did not become `R007`.

## One real failure and the fix

Before commit `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits.

Fix in `fc24abf`: save those constraints on `genie_sessions`, merge them on follow-up, keep spice at 3 or higher, and do not raise quantity.

## How to read a pass

A pass means the stored cart and orders satisfied the intent `expect` flags: diet, allergen, max total, no order before yes, clarifying question, refuse-or-alternative, high-value re-ask, and no `R007` substitution for Spice House 7.

Limits of this judge:

- Jain `diet_ok` requires every stored item to have `jain_friendly: true`.
- If a city has no matching dish, an empty cart plus a safe alternative offer counts as success for refuse-or-alternative and confirm-before-order intents.
- Multi-turn `preview then yes` did store one order. `yes, but make it two` stored cart total ₹462 and placed no order.
- Intent 1’s `expect` block still has no ETA flag. The 30-minute limit is a planner check, not an eval `expect`.
- Saved budget is enforced in commerce code. The eval judge still reads the stored cart total.

## Fallback

This eval did not measure LLM tool-calling quality, token cost, or model refusals. Live health currently reports `groq: false`. Re-run `npm run eval` with Groq available to replace these planner numbers.
