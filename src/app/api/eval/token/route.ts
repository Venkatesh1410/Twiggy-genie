import { connection } from "next/server";
import { createEvalUser } from "@/lib/auth";
import { handleRoute, json, readJson } from "@/lib/http";

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const body = await readJson(request);
    const result = await createEvalUser(body);
    return json({ token: result.token });
  });
}
