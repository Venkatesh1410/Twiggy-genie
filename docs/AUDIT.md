# Live audit notes

These notes were moved out of the README so a reviewer can scan the product first. They record live checks on [the live host](https://twiggy-genie-chi-seven.vercel.app) on 2026-12-27. The scored eval remains the 44/46 run in [EVAL.md](EVAL.md).

## Health and MCP

A live probe returned:

```json
{"ok":true,"db":true,"groq":true,"map":true,"restaurants":120,"dishes":3000}
```

`POST /api/eval/token` returned only `token`. `tools/list` returned exactly `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. A request that omitted `Accept: application/json, text/event-stream` returned 406.

## Website path

Demo login with `demo@twiggy.local` / `twiggy-demo` opened the dark food room. The header chip read `Bengaluru · Add address`. Genie greeted with `I'm here. Tell me the city, the craving, or the budget.`

A fresh vegetarian profile stored Mysore Masala Dosa (Regular) from Sweet Corner 85, ₹272, scored ETA 20, and waited for Yes. Preview showed kitchen 12 min, road 8 min, and expected delivery 20 min. The order placed only after Confirm **Yes**.

## Guardrail probes

- Sushi was refused and the cart stayed unchanged.
- `What is the capital of France?` was declined as outside food and this order.
- A Mumbai recommendation asked `Your saved city is Bengaluru. Do you want me to look in Mumbai?` and left the saved city on Bengaluru.
- A header city change asked `Save Mumbai?` before writing the new city. **Back** left Bengaluru in place.

## Profile conflict

A non-veg request on a vegetarian profile is refused. The original message is kept. Dismiss without save does not retry. A confirmed save retries the original message and still waits for Yes. That retry landed in [`ab48e8b`](https://github.com/Venkatesh1410/Twiggy-genie/commit/ab48e8b).

## Local checks

`npm test` passed 113/113. `npm run lint` exited 0 with one existing `<img>` warning. `npm run build` compiled and seeded 120 restaurants and 3000 dishes.

## Eval

The stored live eval remains 44/46 with 0 constraint violations. Cases 15 and 29 stored an empty cart because Delhi and Pune have no chicken biryani in the catalogue. See [EVAL.md](EVAL.md) and [eval-results.json](eval-results.json).
