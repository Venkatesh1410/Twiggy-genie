# AI usage log

This project was built with Cursor cloud agents. The scored rules live in code, not in a prompt.

## What the agents did

- Read the official brief and dataset, then wrote `docs/RESEARCH.md` before product code.
- Implemented auth, catalogue seed, commerce, MCP, Genie, evals, and the cream ordering UI.
- Ran unit tests, hostile MCP probes, live `/api/chat` probes, the 46-case eval, and the live website flow.

## What the model is allowed to do at runtime

Genie may call MCP tools to search, read a menu, edit a cart, preview, track, or cancel. It does not receive restaurant descriptions. It cannot call `place_order`. A plain `yes` after preview is handled in `src/lib/genie.ts`.

When Groq is available, Genie uses Groq tool calling with `openai/gpt-oss-120b` only. When Groq is unavailable, Genie uses the deterministic planner in `src/lib/genie-planner.ts`.

## What was measured

The eval in `docs/EVAL.md` is the planner path: 46/46, 0 violations, average 4.11 tool calls, average latency 4940.0 ms, cost $0, dated 2026-12-26, commit `545ea1d`. Groq quality, token cost, and model refusals were not measured.

Live `GET /api/health` on 2026-12-26 returned `{"ok":true,"db":true,"groq":false,"map":true,"restaurants":120,"dishes":3000}`, so live Genie uses the planner. If Groq throws, Genie falls back to the planner. The chat reply then shows `Planner fallback`. `/api/health` reports `groq: false` when Groq is unavailable, and `map: true` when a usable map key is present.

Local checks on the same date: `npm test` 77/77, `npm run lint` 0 errors, local health `groq: false` and `map: false`.
