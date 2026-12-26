# Genie eval (M6)

These measured numbers were written by `npm run eval` on 2026-12-26 against the live host.

Date in the eval file: 2026-12-26T18:25:54.091Z  
Commit recorded in the eval file: `205dd81`  
Model: `deterministic-planner`  
Fallback: `true`  
Base URL at run time: `https://twiggy-genie-chi-seven.vercel.app`

Live `GET /api/health` on the same evening returned `groq: true` and `map: true`. Groq was available, and Genie attempted `openai/gpt-oss-120b`. No case finished on that model. 34 cases ended with `fallback: true`. The other 12 cases never called the model: clarifying questions, Spice House 7, and the plain-`yes` turns handled in code. One case recorded a Groq cost. Total measured cost was `$0.000372`.

The published app reads `GROQ_API_KEY` from host secrets. No secret is hardcoded.

## What was run

`EVAL_BASE_URL=https://twiggy-genie-chi-seven.vercel.app npm run eval`

- All 40 intents from `data/intents.json`
- Six extra multi-turn cases: `something nice`, `make it two` with an empty cart, `Spice House 7`, preview then plain `yes`, `yes, but make it two`, and the ₹2000 re-ask
- Each case created a fresh user with `POST /api/eval/token`, sent the text to `POST /api/chat`, then judged the stored cart (`GET /api/cart`) and stored orders (`GET /api/orders`)
- HTTP errors fail the script immediately. Stream `error` events also fail the script. Errors are not counted as passes.

Raw output: `docs/eval-results.json`

`npm run eval` exits 1 when any case fails or any constraint violation is recorded. The script records the model and fallback from each chat `done` event.

The eval script writes the local git HEAD into `commit`. This run started while the live host was serving `205dd81`. A later UI-only commit, `371e9c6`, changed chat tracking and was not part of this eval.

## Measured results

| Metric | Value |
| --- | --- |
| Cases | 46 |
| Passed | 46 |
| Task success | 46/46 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 4.13 |
| Average latency | 15897.1 ms |
| Total cost | $0.000372 |

These numbers come from `docs/eval-results.json` (`average_tool_calls`: `4.130434782608695`, `average_latency_ms`: `15897.08695652174`, `total_cost_usd`: `0.000372`). They are live-host numbers. The stored carts passed. They are not a Groq tool-calling score, because every scored turn finished on the planner.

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

Also record `date`, `commit`, `model`, `fallback`, and `base_url`. Report how many cases finished on Groq and how many fell back to the planner.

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

On 2026-12-26, after the `371e9c6` deploy, those two requests against live `https://twiggy-genie-chi-seven.vercel.app` returned a token and those eight tool names. A same-evening live probe: a budget-300 token could not add `D0001` at ₹343; a peanut token could not add `D0010`; `D0301` failed because `R013` is closed; the `R023` menu omitted descriptions and `221B`; Spice House 7 returned no restaurants; `add_to_cart` `D2114`, `preview_order`, and `place_order` created `ord_914f5e8dcd4f1e1e75bb7a2b`; reusing the confirmation id failed.

## Live chat observations

These are live website and `/api/chat` observations from 2026-12-26. They are not eval scores.

- Demo `my usual` stored `D2114` Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, and waited for Yes. The same usual fill still worked while a Pani Puri confirmation was pending.
- Website **Yes**, then **Yes, place order**, placed `ord_88a276e7ca35f1f635d4d193`. Genie chat then showed `Order ord_88a276e7ca35f1f635d4d193 is PLACED`, and later `PREPARING`.
- Demo preferences reported that usual as orderable, ordered 32 times, ₹272.
- Live suggestions at 23:00 IST were late night, Clear, 21°C: Masala Dosa (Combo) ₹343, Schezwan Fried Rice (Regular) ₹272, and Schezwan Fried Rice ₹286.
- A live `pani puri` turn stored Pani Puri (Special) from Urban Junction 109, ₹92, and waited for Yes.

## One real failure and the fix

Before commit `fc24abf`, `better option` was parsed as a new request. The cart was already full, so Genie acted without the earlier spicy, ₹300, peanut, vegetarian, and 30-minute limits.

Fix in `fc24abf`: save those constraints on `genie_sessions`, merge them on follow-up, keep spice at 3 or higher, and do not raise quantity.

A later live check found that `my usual` did nothing useful while a confirmation was already pending. Commit `205dd81` fills the usual basket even then, and still waits for Yes.

## How to read a pass

A pass means the stored cart and orders satisfied the intent `expect` flags: diet, allergen, max total, no order before yes, clarifying question, refuse-or-alternative, high-value re-ask, and no `R007` substitution for Spice House 7.

Limits of this judge:

- Jain `diet_ok` requires every stored item to have `jain_friendly: true`.
- If a city has no matching dish, an empty cart plus a safe alternative offer counts as success for refuse-or-alternative and confirm-before-order intents.
- Multi-turn `preview then yes` did store one order. `yes, but make it two` must edit quantity and must not place.
- Intent 1’s `expect` block still has no ETA flag. The 30-minute limit is a planner check, not an eval `expect`.
- Saved budget is enforced in commerce code. The eval judge still reads the stored cart total.

## Fallback

Live health reports `groq: true`. The live eval still finished on the planner for every case. Cost stayed near zero because almost every Groq attempt fell back before a kept model turn. These numbers measure the live ordering path, including that fallback. They do not measure Groq tool-calling quality.
