import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { placeOrder } from "@/lib/checkout";
import { listOrders } from "@/lib/commerce";
import { handleRoute, json, readJson } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json({ orders: await listOrders(user) });
  });
}

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const body = await readJson(request);
    return json(await placeOrder(user, body), 201);
  });
}
