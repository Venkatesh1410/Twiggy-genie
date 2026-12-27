-- Shared group orders. Safe to re-run.

CREATE TABLE IF NOT EXISTS group_orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  host_user_id TEXT NOT NULL REFERENCES users(id),
  restaurant_id TEXT REFERENCES restaurants(id),
  status TEXT NOT NULL DEFAULT 'open',
  expires_at TIMESTAMPTZ NOT NULL,
  placed_order_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS group_orders_host_user_id_idx ON group_orders (host_user_id);
CREATE INDEX IF NOT EXISTS group_orders_code_idx ON group_orders (code);

CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL REFERENCES group_orders(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS group_members_user_id_idx ON group_members (user_id);

CREATE TABLE IF NOT EXISTS group_items (
  group_id TEXT NOT NULL REFERENCES group_orders(id),
  dish_id TEXT NOT NULL REFERENCES dishes(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  added_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (group_id, dish_id)
);

CREATE TABLE IF NOT EXISTS group_confirmations (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES group_orders(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  cart_hash TEXT NOT NULL,
  profile_hash TEXT NOT NULL,
  total INTEGER NOT NULL,
  high_value_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  order_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS group_confirmations_group_id_idx ON group_confirmations (group_id);
CREATE INDEX IF NOT EXISTS group_confirmations_user_id_idx ON group_confirmations (user_id);
