import { connection } from "next/server";
import { clearSessionCookie, readTokenFromRequest, revokeToken } from "@/lib/auth";
import { handleRoute, json } from "@/lib/http";

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    await revokeToken(readTokenFromRequest(request));
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
  });
}
