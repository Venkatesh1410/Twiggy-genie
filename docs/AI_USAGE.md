# AI usage log

This project was built with Cursor cloud agents. The scored rules live in code, not in a prompt.

## What the agents did

- Read the official brief and dataset, then wrote `docs/RESEARCH.md` before product code.
- Implemented auth, catalogue seed, commerce, MCP, Genie, evals, and the dark ordering UI.
- Added usual-order memory, live chat tracking, time-of-day suggestions, and a small Hinglish path.
- Ran unit tests, hostile MCP probes, live `/api/chat` probes, the 46-case live eval, and the live website flow.

## What the model is allowed to do at runtime

Genie may call MCP tools to search, read a menu, edit a cart, preview, track, or cancel. It does not receive restaurant descriptions. It cannot call `place_order`. A plain `yes` after preview is handled in `src/lib/genie.ts`.

When Groq is available, Genie may use Groq tool calling with `openai/gpt-oss-120b` only. If Groq is unavailable, throws, or leaves a cart that does not fit the request, Genie uses the deterministic planner in `src/lib/genie-planner.ts`. Usual orders, Hinglish turns, and a pending Yes stay on the server path.

## What was measured

The committed eval in `docs/eval-results.json` ran on 2026-12-27 against the [live site](https://twiggy-genie-chi-seven.vercel.app): 44/46, 0 violations, average 4.37 tool calls, average latency 15475.6 ms, cost $0.0085, commit `5bfce85`. Live health reported `groq: true`. Cases 15 and 29 asked for chicken biryani in Delhi and Pune, where the catalogue has none.

Live checks on 2026-12-27: health `groq: true`, `map: true`, 120 restaurants, 3000 dishes; eight MCP tools; demo login `demo@twiggy.local`; a fresh vegetarian profile stored Mysore Masala Dosa (Regular), ₹272, and waited for Yes; `npm test` 113/113.

Local checks: health `groq: false` and `map: false`.
