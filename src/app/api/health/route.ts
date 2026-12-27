import { connection } from "next/server";
import { getHealthPayload } from "@/lib/health";
import { handleRoute, json } from "@/lib/http";

export async function GET(request: Request) {
  return handleRoute(request, async () => {
    await connection();
    const { payload, status } = await getHealthPayload();
    return json(payload, status);
  });
}
