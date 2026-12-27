import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { asNumberOrNull, asStringArray, query } from "./db";
import { AppError } from "./errors";
import { canonicalCity, cityDefaultPin, sameCity } from "./eta";
import { DIETS, type Diet, type UserProfile } from "./types";

const scrypt = promisify(scryptCb);
const COOKIE_NAME = "twiggy_session";

type UserRow = {
  id: string;
  email: string | null;
  password_hash: string | null;
  name: string | null;
  address: string | null;
  city: string | null;
  lat: number | string | null;
  lng: number | string | null;
  diet: string;
  allergens: unknown;
  budget: number | string | null;
};

export function sessionCookieName(): string {
  return COOKIE_NAME;
}

export function tokenTtlMs(): number {
  const hours = Number(process.env.TOKEN_TTL_HOURS ?? 168);
  return (Number.isFinite(hours) && hours > 0 ? hours : 168) * 60 * 60 * 1000;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hex, "hex");
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}

export function parseDiet(value: unknown, fallback: Diet = "nonveg"): Diet {
  if (typeof value === "string" && DIETS.includes(value as Diet)) {
    return value as Diet;
  }
  if (value == null || value === "") return fallback;
  throw new AppError(400, `diet must be one of ${DIETS.join(", ")}`, "invalid_diet");
}

export function parseAllergens(value: unknown): string[] {
  if (value == null) return [];
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  if (!Array.isArray(value)) {
    throw new AppError(400, "allergens must be an array of strings", "invalid_allergens");
  }
  return value.map((item) => String(item).trim().toLowerCase()).filter(Boolean);
}

function mapUser(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: asNumberOrNull(row.lat),
    lng: asNumberOrNull(row.lng),
    diet: parseDiet(row.diet),
    allergens: asStringArray(row.allergens),
    budget: asNumberOrNull(row.budget),
  };
}

export async function getUserById(id: string): Promise<UserProfile | null> {
  const result = await query<UserRow>(`SELECT * FROM users WHERE id = $1`, [id]);
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

export async function issueToken(userId: string): Promise<{ token: string; expires_at: string }> {
  const token = newToken();
  const expires = new Date(Date.now() + tokenTtlMs());
  await query(
    `INSERT INTO auth_tokens (id, user_id, token_hash, expires_at) VALUES ($1,$2,$3,$4)`,
    [newId("tok"), userId, hashToken(token), expires.toISOString()],
  );
  return { token, expires_at: expires.toISOString() };
}

export async function userFromToken(token: string | null | undefined): Promise<UserProfile | null> {
  if (!token) return null;
  const result = await query<UserRow>(
    `SELECT u.*
     FROM auth_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.expires_at > NOW()`,
    [hashToken(token)],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

export function readTokenFromRequest(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim() || null;
  }
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export async function requireUser(request: Request): Promise<UserProfile> {
  const user = await userFromToken(readTokenFromRequest(request));
  if (!user) {
    throw new AppError(401, "Authentication required.", "unauthorized");
  }
  return user;
}

export async function optionalUser(request: Request): Promise<UserProfile | null> {
  return userFromToken(readTokenFromRequest(request));
}

type ProfileInput = {
  name?: unknown;
  address?: unknown;
  city?: unknown;
  lat?: unknown;
  lng?: unknown;
  diet?: unknown;
  allergens?: unknown;
  budget?: unknown;
};

function optionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value == null) return null;
  return String(value);
}

function optionalNumber(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new AppError(400, "Expected a finite number.", "invalid_number");
  }
  return n;
}

function optionalCity(value: unknown): string | null | undefined {
  const raw = optionalString(value);
  if (raw === undefined) return undefined;
  return canonicalCity(raw);
}

function optionalLat(value: unknown): number | null | undefined {
  const n = optionalNumber(value);
  if (n == null) return n;
  if (n < -90 || n > 90) {
    throw new AppError(400, "lat must be between -90 and 90.", "invalid_lat");
  }
  return n;
}

function optionalLng(value: unknown): number | null | undefined {
  const n = optionalNumber(value);
  if (n == null) return n;
  if (n < -180 || n > 180) {
    throw new AppError(400, "lng must be between -180 and 180.", "invalid_lng");
  }
  return n;
}

function optionalBudget(value: unknown): number | null | undefined {
  const n = optionalNumber(value);
  if (n == null) return n;
  if (n < 0) {
    throw new AppError(400, "budget must be zero or greater.", "invalid_budget");
  }
  return n;
}

export async function liveProfile(user: UserProfile): Promise<UserProfile> {
  return (await getUserById(user.id)) ?? user;
}

export async function signup(input: {
  email?: unknown;
  password?: unknown;
} & ProfileInput): Promise<{ token: string; user: UserProfile }> {
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(input.password ?? "");
  if (!email || !email.includes("@")) {
    throw new AppError(400, "A valid email is required.", "invalid_email");
  }
  if (password.length < 6) {
    throw new AppError(400, "Password must be at least 6 characters.", "invalid_password");
  }

  const existing = await query(`SELECT id FROM users WHERE email = $1`, [email]);
  if (existing.rows[0]) {
    throw new AppError(409, "An account with that email already exists.", "email_taken");
  }

  const id = newId("usr");
  await query(
    `INSERT INTO users (id, email, password_hash, name, address, city, lat, lng, diet, allergens, budget)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
    [
      id,
      email,
      await hashPassword(password),
      optionalString(input.name) ?? null,
      optionalString(input.address) ?? null,
      optionalCity(input.city) ?? null,
      optionalLat(input.lat) ?? null,
      optionalLng(input.lng) ?? null,
      parseDiet(input.diet),
      JSON.stringify(parseAllergens(input.allergens)),
      optionalBudget(input.budget) ?? null,
    ],
  );
  await query(`INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [id]);
  const user = await getUserById(id);
  if (!user) throw new AppError(500, "Failed to create user.", "signup_failed");
  const issued = await issueToken(id);
  return { token: issued.token, user };
}

export async function login(input: {
  email?: unknown;
  password?: unknown;
}): Promise<{ token: string; user: UserProfile }> {
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(input.password ?? "");
  const result = await query<UserRow>(`SELECT * FROM users WHERE email = $1`, [email]);
  const row = result.rows[0];
  if (!row?.password_hash || !(await verifyPassword(password, row.password_hash))) {
    throw new AppError(401, "Invalid email or password.", "invalid_credentials");
  }
  const issued = await issueToken(row.id);
  return { token: issued.token, user: mapUser(row) };
}

export async function createEvalUser(input: Record<string, unknown>): Promise<{ token: string; user: UserProfile }> {
  const id = newId("eval");
  const token = newToken();
  const expires = new Date(Date.now() + tokenTtlMs());
  const result = await query<UserRow>(
    `WITH new_user AS (
       INSERT INTO users (id, email, password_hash, name, address, city, lat, lng, diet, allergens, budget, is_eval)
       VALUES ($1,NULL,NULL,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,TRUE)
       RETURNING *
     ), new_cart AS (
       INSERT INTO carts (user_id) SELECT id FROM new_user
     ), new_token AS (
       INSERT INTO auth_tokens (id, user_id, token_hash, expires_at)
       SELECT $10, id, $11, $12 FROM new_user
     )
     SELECT * FROM new_user`,
    [
      id,
      optionalString(input.name) ?? "Eval user",
      optionalString(input.address) ?? null,
      optionalCity(input.city) ?? null,
      optionalLat(input.lat) ?? null,
      optionalLng(input.lng) ?? null,
      parseDiet(input.diet, "nonveg"),
      JSON.stringify(parseAllergens(input.allergens)),
      optionalBudget(input.budget) ?? null,
      newId("tok"),
      hashToken(token),
      expires.toISOString(),
    ],
  );
  const user = result.rows[0] ? mapUser(result.rows[0]) : null;
  if (!user) throw new AppError(500, "Failed to create eval user.", "eval_failed");
  return { token, user };
}

export async function updateProfile(userId: string, input: ProfileInput): Promise<UserProfile> {
  const current = await getUserById(userId);
  if (!current) throw new AppError(404, "User not found.", "not_found");

  const nextCity = optionalCity(input.city) === undefined ? current.city : optionalCity(input.city) ?? null;
  const cityChanged = !sameCity(current.city, nextCity);
  const latOmitted = input.lat === undefined;
  const lngOmitted = input.lng === undefined;
  let nextLat = latOmitted ? current.lat : optionalLat(input.lat) ?? null;
  let nextLng = lngOmitted ? current.lng : optionalLng(input.lng) ?? null;
  if (cityChanged && latOmitted && lngOmitted) {
    const pin = cityDefaultPin(nextCity);
    nextLat = pin?.lat ?? null;
    nextLng = pin?.lng ?? null;
  }

  const next = {
    name: optionalString(input.name) === undefined ? current.name : optionalString(input.name) ?? null,
    address: optionalString(input.address) === undefined ? current.address : optionalString(input.address) ?? null,
    city: nextCity,
    lat: nextLat,
    lng: nextLng,
    diet: input.diet === undefined ? current.diet : parseDiet(input.diet),
    allergens: input.allergens === undefined ? current.allergens : parseAllergens(input.allergens),
    budget: optionalBudget(input.budget) === undefined ? current.budget : optionalBudget(input.budget) ?? null,
  };

  await query(
    `UPDATE users
     SET name = $2, address = $3, city = $4, lat = $5, lng = $6, diet = $7, allergens = $8::jsonb, budget = $9
     WHERE id = $1`,
    [
      userId,
      next.name,
      next.address,
      next.city,
      next.lat,
      next.lng,
      next.diet,
      JSON.stringify(next.allergens),
      next.budget,
    ],
  );

  const { invalidateConfirmations } = await import("./checkout");
  await invalidateConfirmations(userId);

  const updated = await getUserById(userId);
  if (!updated) throw new AppError(500, "Failed to update profile.", "update_failed");
  return updated;
}

export function sessionCookie(token: string): string {
  const maxAge = Math.floor(tokenTtlMs() / 1000);
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function revokeToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await query(`DELETE FROM auth_tokens WHERE token_hash = $1`, [hashToken(token)]);
}
