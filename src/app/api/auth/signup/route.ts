import { signup } from "@/lib/auth";
import { handleRoute, jsonWithSession, readJson } from "@/lib/http";

export async function POST(request: Request) {
  return handleRoute(request, async () => {
    const body = await readJson(request);
    const result = await signup(body);
    return jsonWithSession({ token: result.token, user: result.user }, result.token, 201);
  });
}
