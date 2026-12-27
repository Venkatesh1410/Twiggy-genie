import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createGroupOrder, listOpenGroups } from "@/lib/group-orders";
import { handleRoute, json } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json({ groups: await listOpenGroups(user) });
  });
}

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json({ group: await createGroupOrder(user) }, 201);
  });
}
