# Twiggy Genie

Order food from any AI assistant over MCP, with diet, allergy, and confirmation rules in code.

Twiggy Genie is a dusk dining room you can walk into, plus a commerce API and a remote MCP server. Genie can fill a cart. A preview and a plain Yes are what place the order.

## Live app

The live URL is the GitHub homepage for this repo. Sign in with the demo account, or create your own.

- Email: `demo@twiggy.local`
- Password: `twiggy-demo`
- Profile: vegetarian, peanut allergy, Bengaluru, budget ₹400

## What you can do

1. Open the street scene. Swipe up, press Enter Twiggy, or skip the animation.
2. Sign in. Login, chat, cart, and preview stay usable if WebGL is unavailable.
3. Ask Genie for dinner, or browse the menu fallback.
4. Check price, allergens, ETA, and the cart.
5. Preview, then press Yes or type a plain `yes`. `yes, but make it two` edits the cart and does not place.

Themes change the room. They never hide price, allergens, ETA, the cart, or Yes.

## Eval token

Hidden tests mint a user with:

```bash
curl -sS -X POST "$TWIGGY_URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response is `{"token":"..."}`.

## MCP

Endpoint: `POST $TWIGGY_URL/mcp`  
Auth: `Authorization: Bearer <token>`

Tools:

- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `view_cart`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`

`place_order` needs a `confirmation_id` from `preview_order`. Restaurant search is exact or substring only. Descriptions are omitted from MCP results.

Example:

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

## Catalogue rules

- 120 restaurants `R001`–`R120`, 3,000 dishes `D0001`–`D3000`
- Closed kitchens cannot take orders: `R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`
- Diet: veg = veg only; jain = `jain_friendly`; eggetarian = veg or egg; nonveg = any dish that still passes allergens
- ETA = prep minutes + travel minutes. Travel uses haversine distance at 22 km/h, minimum 8 minutes. Details: `ARCHITECTURE.md`

## Evals

`docs/EVAL.md` records the latest run. The judge reads the stored cart and orders, not Genie's prose.

Current planner run: 45/45 cases, 0 constraint violations, average 17 tool calls, average 113.0 ms, $0. Groq evals were not run because `GROQ_API_KEY` was unset on the build machine.

## Run locally

```bash
npm install
npm run dev
```

The dev server listens on `http://127.0.0.1:43147`.

```bash
npm test
EVAL_BASE_URL=http://127.0.0.1:43147 npm run eval
```

Copy `.env.example` if you want Postgres or Groq. If `DATABASE_URL` is unset, local runs use PGlite in `.pglite/`. If `GROQ_API_KEY` is unset, Genie uses the deterministic planner and still calls the same tools.

Production:

```bash
npm run build
npm start
```

`npm start` binds `0.0.0.0` and uses `PORT`.

## Docs

- `ARCHITECTURE.md` — confirmation ids, ETA, guardrails, Genie Yes gate
- `docs/RESEARCH.md` — brief, dataset facts, pattern research
- `docs/EVAL.md` — eval method, failures, honest numbers
- `docs/AI_USAGE.md` — what agents and the runtime model did

## License

MIT. See `LICENSE`.
