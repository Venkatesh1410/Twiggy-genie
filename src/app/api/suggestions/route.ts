import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRoute, json } from "@/lib/http";
import { suggestDishes } from "@/lib/suggestions";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json(await suggestDishes(user));
  });
}
