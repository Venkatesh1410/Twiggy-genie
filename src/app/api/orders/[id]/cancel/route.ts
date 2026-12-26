import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { cancelOrder } from "@/lib/commerce";
import { handleRoute, json } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const { id } = await context.params;
    return json({ order: await cancelOrder(user, id) });
  });
}
