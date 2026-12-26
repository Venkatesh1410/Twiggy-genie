# AI usage log

This project was built with Cursor cloud agents. The scored rules live in code, not in a prompt.

## What the agents did

- Read the official brief and dataset, then wrote `docs/RESEARCH.md` before product code.
- Implemented auth, catalogue seed, commerce, MCP, Genie, evals, and the cream ordering UI.
- Added usual-order memory, live chat tracking, time-of-day suggestions, and a small Hinglish path.
- Ran unit tests, hostile MCP probes, live `/api/chat` probes, the 46-case live eval, and the live website flow.

## What the model is allowed to do at runtime

Genie may call MCP tools to search, read a menu, edit a cart, preview, track, or cancel. It does not receive restaurant descriptions. It cannot call `place_order`. A plain `yes` after preview is handled in `src/lib/genie.ts`.

When Groq is available, Genie may use Groq tool calling with `openai/gpt-oss-120b` only. If Groq is unavailable, throws, or leaves a cart that does not fit the request, Genie uses the deterministic planner in `src/lib/genie-planner.ts`. Usual orders, Hinglish turns, and a pending Yes stay on the server path.

## What was measured

The eval in `docs/EVAL.md` ran on 2026-12-26 against `https://twiggy-genie-chi-seven.vercel.app`: 46/46, 0 violations, average 4.13 tool calls, average latency 15897.1 ms, cost $0.000372, commit `205dd81`. Live health reported `groq: true`. No eval case finished on Groq. 34 cases fell back to the planner.

Live checks on the same evening: health `groq: true`, `map: true`, 120 restaurants, 3000 dishes; eight MCP tools; demo `my usual` stored Mysore Masala Dosa (Regular), ₹272; website Yes placed `ord_88a276e7ca35f1f635d4d193`; chat tracking moved from `PLACED` to `PREPARING`; `npm test` 84/84; `npm run lint` 0 errors.

Local checks: health `groq: false` and `map: false`.
