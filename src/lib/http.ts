import { NextResponse } from "next/server";
import { sessionCookie } from "./auth";
import { ensureReady } from "./db";
import { AppError, isAppError } from "./errors";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function assertCsrf(request: Request): void {
  if (!STATE_CHANGING.has(request.method.toUpperCase())) return;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new AppError(403, "Cross-site request blocked.", "csrf");
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new AppError(400, "JSON body must be an object.", "invalid_json");
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "Invalid JSON body.", "invalid_json");
  }
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return NextResponse.json(data, { status, headers });
}

export function jsonWithSession(data: unknown, token: string, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Set-Cookie": sessionCookie(token) },
  });
}

export function errorResponse(error: unknown) {
  if (isAppError(error)) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "Internal server error.", code: "internal" }, { status: 500 });
}

export async function handleRoute(
  request: Request,
  fn: () => Promise<Response>,
): Promise<Response> {
  try {
    assertCsrf(request);
    await ensureReady();
    return await fn();
  } catch (error) {
    return errorResponse(error);
  }
}

export function parseBoolean(value: string | null): boolean | null {
  if (value == null || value === "") return null;
  if (["1", "true", "yes"].includes(value.toLowerCase())) return true;
  if (["0", "false", "no"].includes(value.toLowerCase())) return false;
  return null;
}

export function parseNumberParam(value: string | null): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
