import { connection } from "next/server";
import { optionalUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { handleRoute, json } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  return handleRoute(request, async () => {
    const { id } = await context.params;
    const user = await optionalUser(request);
    const menu = await getMenu(id, user);
    return json(menu);
  });
}
