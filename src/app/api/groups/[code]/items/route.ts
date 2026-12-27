import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { addGroupItem } from "@/lib/group-orders";
import { handleRoute, json, readJson } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const { code } = await context.params;
    const body = await readJson(request);
    const dishId = body.dish_id ?? body.id;
    return json({ group: await addGroupItem(user, code, { ...body, dish_id: dishId }) });
  });
}
