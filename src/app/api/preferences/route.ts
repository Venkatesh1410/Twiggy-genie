import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRoute, json } from "@/lib/http";
import { loadPreferenceMemory } from "@/lib/preferences";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json(await loadPreferenceMemory(user));
  });
}
