import { connection } from "next/server";
import { requireUser, updateProfile } from "@/lib/auth";
import { handleRoute, json, readJson } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    return json({ user });
  });
}

export async function PATCH(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const body = await readJson(request);
    const updated = await updateProfile(user.id, body);
    return json({ user: updated });
  });
}
