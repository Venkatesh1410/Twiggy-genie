import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { placeGroupOrder } from "@/lib/group-orders";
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
    return json(await placeGroupOrder(user, code, body), 201);
  });
}
