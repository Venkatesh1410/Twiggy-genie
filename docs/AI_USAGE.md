# AI usage log

This project was built with Cursor cloud agents. The scored rules live in code, not in a prompt.

## What the agents did

- Read the official brief and dataset, then wrote `docs/RESEARCH.md` before product code.
- Implemented auth, catalogue seed, commerce, MCP, Genie, evals, and the 3D ordering UI.
- Ran unit tests, hostile MCP probes, live `/api/chat` probes, and the 45-case eval.

## What the model is allowed to do at runtime

Genie may call MCP tools to search, read a menu, edit a cart, preview, track, or cancel. It does not receive restaurant descriptions. It cannot call `place_order`. A plain `yes` after preview is handled in `src/lib/genie.ts`.

When Groq is available, Genie uses Groq tool calling (`openai/gpt-oss-120b`, then `llama-3.3-70b-versatile`). When Groq is unavailable, Genie uses the deterministic planner in `src/lib/genie-planner.ts`.

## What was not measured

The eval in `docs/EVAL.md` is the planner path: 45/45, 0 violations, average 3.91 tool calls, average latency 4505.2 ms, cost $0, dated 2026-12-26. Those planner numbers were not re-run in this pass. Groq quality, token cost, and model refusals were not measured. Live `GET /api/health` on 2026-12-26 returned `{"ok":true,"db":true,"groq":false,"map":true,"restaurants":120,"dishes":3000}`, so live Genie uses the planner. If Groq throws, Genie falls back to the planner. The chat reply then shows `Planner fallback`. `/api/health` reports `groq: false` when Groq is unavailable, and `map: true` when a usable map key is present.
