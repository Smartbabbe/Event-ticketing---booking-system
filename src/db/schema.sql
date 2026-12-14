PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'attendee'
    CHECK (role IN ('organizer', 'attendee', 'staff'))
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  city TEXT NOT NULL CHECK (length(trim(city)) > 0),
  venue TEXT NOT NULL CHECK (length(trim(venue)) > 0),
  starts_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED'))
);

CREATE TABLE IF NOT EXISTS ticket_tiers (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  price_cents INTEGER NOT NULL
    CHECK (typeof(price_cents) = 'integer' AND price_cents BETWEEN 0 AND 100000000),
  capacity INTEGER NOT NULL
    CHECK (typeof(capacity) = 'integer' AND capacity BETWEEN 1 AND 1000000),
  sold INTEGER NOT NULL DEFAULT 0
    CHECK (typeof(sold) = 'integer' AND sold >= 0 AND sold <= capacity)
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE CHECK (length(trim(reference)) > 0),
  user_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT NOT NULL REFERENCES events(id),
  tier_id TEXT NOT NULL REFERENCES ticket_tiers(id),
  quantity INTEGER NOT NULL
    CHECK (typeof(quantity) = 'integer' AND quantity BETWEEN 1 AND 10),
  amount_cents INTEGER NOT NULL
    CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
  status TEXT NOT NULL
    CHECK (status IN ('pending', 'paid', 'cancelled', 'refunded', 'checked_in')),
  created_at TEXT NOT NULL,
  paid_at TEXT,
  cancelled_at TEXT,
  expires_at TEXT,
  cancel_reason TEXT CHECK (cancel_reason IN ('user', 'expired') OR cancel_reason IS NULL),
  refund_cents INTEGER CHECK (refund_cents IS NULL OR
    (typeof(refund_cents) = 'integer' AND refund_cents >= 0)),
  refunded_at TEXT,
  checked_in_at TEXT
);

CREATE TABLE IF NOT EXISTS waitlist_entries (
  id TEXT PRIMARY KEY,
  tier_id TEXT NOT NULL REFERENCES ticket_tiers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  quantity INTEGER NOT NULL
    CHECK (typeof(quantity) = 'integer' AND quantity BETWEEN 1 AND 10),
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'offered', 'accepted', 'expired')),
  created_at TEXT NOT NULL,
  offer_expires_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS waitlist_one_active_entry_per_user
  ON waitlist_entries (tier_id, user_id)
  WHERE status IN ('waiting', 'offered');

CREATE UNIQUE INDEX IF NOT EXISTS waitlist_one_offer_per_tier
  ON waitlist_entries (tier_id)
  WHERE status = 'offered';
