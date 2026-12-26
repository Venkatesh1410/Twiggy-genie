import { query } from "./db";

export type GenieAwaiting = "yes" | "high_value" | null;

export type GenieSession = {
  user_id: string;
  confirmation_id: string | null;
  preview: Record<string, unknown> | null;
  awaiting: GenieAwaiting;
  high_value_asked: boolean;
  last_question: string | null;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  constraints: import("./genie-policy").SavedConstraints | null;
};

type SessionRow = {
  user_id: string;
  confirmation_id: string | null;
  preview: unknown;
  awaiting: string | null;
  high_value_asked: boolean | string;
  last_question: string | null;
  messages: unknown;
  constraints: unknown;
};

function asMessages(value: unknown): GenieSession["messages"] {
  if (Array.isArray(value)) {
    return value.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const rec = row as { role?: unknown; content?: unknown };
      if ((rec.role === "user" || rec.role === "assistant") && typeof rec.content === "string") {
        return [{ role: rec.role, content: rec.content }];
      }
      return [];
    });
  }
  if (typeof value === "string") {
    try {
      return asMessages(JSON.parse(value) as unknown);
    } catch {
      return [];
    }
  }
  return [];
}

function asPreview(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return asPreview(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function mapSession(row: SessionRow): GenieSession {
  const awaiting = row.awaiting === "yes" || row.awaiting === "high_value" ? row.awaiting : null;
  return {
    user_id: row.user_id,
    confirmation_id: row.confirmation_id,
    preview: asPreview(row.preview),
    awaiting,
    high_value_asked: row.high_value_asked === true || row.high_value_asked === "t",
    last_question: row.last_question,
    messages: asMessages(row.messages),
    constraints: asConstraints(row.constraints),
  };
}

function asConstraints(value: unknown): GenieSession["constraints"] {
  const preview = asPreview(value);
  if (!preview) return null;
  return {
    dish: typeof preview.dish === "string" ? preview.dish : null,
    cuisine: typeof preview.cuisine === "string" ? preview.cuisine : null,
    maxPrice: typeof preview.maxPrice === "number" ? preview.maxPrice : null,
    maxEta: typeof preview.maxEta === "number" ? preview.maxEta : null,
    spiceMin: typeof preview.spiceMin === "number" ? preview.spiceMin : null,
    spiceMax: typeof preview.spiceMax === "number" ? preview.spiceMax : null,
    vegetarian: preview.vegetarian === true,
    noPeanuts: preview.noPeanuts === true,
  };
}

export async function loadGenieSession(userId: string): Promise<GenieSession> {
  const result = await query<SessionRow>(`SELECT * FROM genie_sessions WHERE user_id = $1`, [userId]);
  if (result.rows[0]) return mapSession(result.rows[0]);
  await query(`INSERT INTO genie_sessions (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [
    userId,
  ]);
  return {
    user_id: userId,
    confirmation_id: null,
    preview: null,
    awaiting: null,
    high_value_asked: false,
    last_question: null,
    messages: [],
    constraints: null,
  };
}

export async function saveGenieSession(session: GenieSession): Promise<void> {
  await query(
    `INSERT INTO genie_sessions (
       user_id, confirmation_id, preview, awaiting, high_value_asked, last_question, messages, constraints, updated_at
     ) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7::jsonb,$8::jsonb,NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       confirmation_id = EXCLUDED.confirmation_id,
       preview = EXCLUDED.preview,
       awaiting = EXCLUDED.awaiting,
       high_value_asked = EXCLUDED.high_value_asked,
       last_question = EXCLUDED.last_question,
       messages = EXCLUDED.messages,
       constraints = EXCLUDED.constraints,
       updated_at = NOW()`,
    [
      session.user_id,
      session.confirmation_id,
      session.preview ? JSON.stringify(session.preview) : null,
      session.awaiting,
      session.high_value_asked,
      session.last_question,
      JSON.stringify(session.messages.slice(-24)),
      session.constraints ? JSON.stringify(session.constraints) : null,
    ],
  );
}

export async function clearGenieConfirmation(userId: string): Promise<void> {
  await query(
    `UPDATE genie_sessions
     SET confirmation_id = NULL, preview = NULL, awaiting = NULL, updated_at = NOW()
     WHERE user_id = $1`,
    [userId],
  );
}
