import { requireUser } from "@/lib/auth";
import { addToCart, getCart, removeFromCart, updateCartItem } from "@/lib/commerce";
import { handleRoute, json, readJson } from "@/lib/http";

export async function GET(request: Request) {
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json({ cart: await getCart(user) });
  });
}

export async function POST(request: Request) {
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const body = await readJson(request);
    const dishId = body.dish_id ?? body.id;
    return json(await addToCart(user, { ...body, dish_id: dishId }));
  });
}

export async function PATCH(request: Request) {
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const body = await readJson(request);
    const dishId = body.dish_id ?? body.id;
    return json(await updateCartItem(user, { ...body, dish_id: dishId }));
  });
}

export async function DELETE(request: Request) {
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const url = new URL(request.url);
    let dishId = url.searchParams.get("dish_id") ?? url.searchParams.get("id");
    if (!dishId) {
      const body = await readJson(request);
      const raw = body.dish_id ?? body.id;
      dishId = raw == null ? null : String(raw);
    }
    return json(await removeFromCart(user, dishId));
  });
}
