import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { previewOrder } from "@/lib/checkout";
import { handleRoute, json, readJson } from "@/lib/http";

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const body = await readJson(request);
    return json(await previewOrder(user, body));
  });
}
