import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { getGroupOrder } from "@/lib/group-orders";
import { handleRoute, json } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const { code } = await context.params;
    return json({ group: await getGroupOrder(user, code) });
  });
}
