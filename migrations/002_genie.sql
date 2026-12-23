-- Genie chat session: confirmation ids stay server-side per user.

CREATE TABLE IF NOT EXISTS genie_sessions (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  confirmation_id TEXT,
  preview JSONB,
  awaiting TEXT,
  high_value_asked BOOLEAN NOT NULL DEFAULT FALSE,
  last_question TEXT,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
