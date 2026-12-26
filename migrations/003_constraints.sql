ALTER TABLE genie_sessions
  ADD COLUMN IF NOT EXISTS constraints JSONB;
