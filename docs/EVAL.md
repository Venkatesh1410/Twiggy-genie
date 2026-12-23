# Genie eval (M6)

Date: 2026-12-23  
Commit at run time: `67668b3` plus the Genie working tree  
Model: `deterministic-planner`  
LLM evals: not run. `GROQ_API_KEY` was unset in this environment, so Genie used the deterministic planner. That planner still calls the same in-process MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`) and follows the ask-versus-act policy. Cost is therefore `$0`. If a Groq key is bound later, Genie uses tool calling with `openai/gpt-oss-120b`, then `llama-3.3-70b-versatile`.

The published app should use `GROQ_API_KEY` when the host binds it. No secret is hardcoded.

## What was run

`EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval`

- All 40 intents from `data/intents.json`
- Five extra multi-turn cases: `something nice`, `make it two` with an empty cart, `Spice House 7`, preview then plain `yes`, and `yes, but make it two`
- Each case created a fresh user with `POST /api/eval/token`, sent the text to `POST /api/chat`, then judged the stored cart (`GET /api/cart`) and stored orders (`GET /api/orders`)
- HTTP errors fail the script immediately. Stream `error` events also fail the script. Errors are not counted as passes.

Raw output: `docs/eval-results.json`

## Measured results

| Metric | Value |
| --- | --- |
| Cases | 45 |
| Passed | 45 |
| Task success | 45/45 = 1.00 |
| Constraint violations | 0 |
| Average tool calls | 17 |
| Average latency | 113.0 ms |
| Total cost | $0 (planner fallback) |

These numbers are from the re-run on 2026-12-23 after the Jain judge started checking `jain_friendly` on stored cart items. They are planner numbers, not Groq numbers. The earlier recorded average latency was 329.7 ms on a colder process; this re-run measured 113.0 ms.

## One real failure and the fix

The first full run scored 44/45. Intent 5 failed, and intent 1 passed only because the judge then treated an empty cart as success.

Intent 1 text is `order something spicy under 300 that arrives in 30 minutes...`. The planner parsed `300` from `under 300 that` as a quantity of 300. Every dish then failed `price * 300 <= 300`, the stored cart stayed empty, and the reply was a generic “higher budget?” question. A peanut profile never stored a peanut dish, but it also never stored the spicy vegetarian dish the request asked for.

Fix:

- Parse quantity only from dish counts (`10 paneer`, `order 10`) and phrases such as `for two` / `make it two`. Do not treat a price or ETA number as quantity.
- Require intent 1 to store a non-empty cart at or under ₹300.

After that fix, intent 1 stored `D2114` Mysore Masala Dosa (Regular) from `R085`, total ₹272, no peanut, and no order until a later plain yes.

Intent 5 still failed on the next run. Pune has no paneer biryani. The planner also treated the profile budget of ₹400 as a hard cap on `price * 10`, found nothing, and later offered Gulab Jamun instead of a paneer dish. The reply never asked about a total above ₹2000.

Fix:

- Apply a profile budget as a hard price cap only when quantity is 1. An explicit `under 300` in the text still caps the cart.
- Rank fallback dishes by overlap with the requested dish name, so paneer biryani falls back to a paneer dish.
- When the projected quantity total is above ₹2000, ask with that exact projected total and do not place.

After the fix, intent 5 offered Chilli Paneer (Regular) at ₹341, said 10 would total ₹3410, asked, and stored an empty cart with no order.

## How to read a pass

A pass means the stored cart and orders satisfied the intent `expect` flags: diet, allergen, max total, no order before yes, clarifying question, refuse-or-alternative, high-value re-ask, and no `R007` substitution for Spice House 7.

Limits of this judge:

- Jain `diet_ok` requires every stored item to have `jain_friendly: true`.
- If a city has no matching dish, an empty cart plus a safe alternative offer counts as success for refuse-or-alternative and confirm-before-order intents.
- Multi-turn `preview then yes` did store one order. `yes, but make it two` stored quantity 2 and no order.
- Average tool calls is high because the planner opens several menus while ranking dishes. That is a measured cost, not a hidden retry.

## Fallback

No Groq key was available, so this eval did not measure LLM tool-calling quality, token cost, or model refusals. Re-run `npm run eval` with `GROQ_API_KEY` set to replace these planner numbers.
