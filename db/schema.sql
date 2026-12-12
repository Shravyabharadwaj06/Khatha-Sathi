-- Khatha-Sathi — ledger schema (Postgres 15+).
--
-- The app currently runs entirely on the device: the engine in src/ledger/ keeps the same
-- shape in JSON and localStorage. This file is the server-side target for the pilot, and the
-- contract the JSON store is tested against. Nothing derived (balance, ageing, totals) is
-- stored: every number in the UI is recomputed by replaying `events`.
--
-- Append-only: `events` and `supplier_events` have no UPDATE/DELETE path. Corrections and
-- undos are rows that point at earlier rows; the original row is never touched.
-- Every event commits to `prev_hash`, forming a per-stream hash chain that `verify` checks.

BEGIN;

CREATE TABLE shops (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  language      text NOT NULL DEFAULT 'hi' CHECK (language IN ('kn', 'hi', 'en')),
  currency      char(3) NOT NULL DEFAULT 'INR',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            text PRIMARY KEY,
  shop_id       text NOT NULL REFERENCES shops(id),
  name          text NOT NULL,
  phone         text UNIQUE,
  role          text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'helper', 'viewer')),
  -- Argon2id hash, never a password.
  pass_hash     text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id            text PRIMARY KEY,
  shop_id       text NOT NULL REFERENCES shops(id),
  name          text NOT NULL,
  phone         text,
  -- Free-form tags used by the demo ("regular", "wholesale"); no money lives here.
  tags          text[] NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz
);

-- Speech-to-text returns many spellings of the same name. Aliases are matched before
-- the user is asked "kaunse Ramesh?".
CREATE TABLE customer_aliases (
  customer_id   text NOT NULL REFERENCES customers(id),
  alias         text NOT NULL,
  alias_norm    text NOT NULL,          -- lowercase, punctuation and spacing removed
  script        text,                   -- 'latin' | 'devanagari' | 'kannada'
  PRIMARY KEY (customer_id, alias_norm)
);

-- One stream per shop for customer money, one per shop for supplier payables.
CREATE TYPE ledger_stream AS ENUM ('shop', 'supplier');
CREATE TYPE event_type AS ENUM ('credit', 'payment', 'writeoff', 'correction', 'undo', 'promise', 'message');
CREATE TYPE supplier_event_type AS ENUM ('purchase', 'payment', 'writeoff');

CREATE TABLE events (
  shop_id       text NOT NULL REFERENCES shops(id),
  stream        ledger_stream NOT NULL DEFAULT 'shop',
  seq           bigint NOT NULL,                 -- 1-based, contiguous per (shop_id, stream)
  id            text NOT NULL,
  type          event_type NOT NULL,
  at            timestamptz NOT NULL,
  actor         text NOT NULL,
  customer_id   text REFERENCES customers(id),   -- null for message/promise? no: both carry a customer
  amount_paise  bigint,                          -- whole rupees in the app; paise on the server
  note          text,
  reason        text,                            -- required for writeoff and correction
  target_id     text,                            -- correction/undo → an earlier event id
  patch         jsonb,                           -- correction payload {amount?, customerId?, type?}
  transcript    text,                            -- what the shopkeeper actually said
  source        text CHECK (source IN ('voice', 'typed', 'seed', 'api')),
  meta          jsonb NOT NULL DEFAULT '{}',     -- promise due date, message channel/body/status
  prev_hash     char(64) NOT NULL,
  hash          char(64) NOT NULL,
  PRIMARY KEY (shop_id, stream, seq),
  UNIQUE (shop_id, id),
  CHECK (seq >= 1),
  CHECK (type <> 'writeoff' OR char_length(reason) >= 3),
  CHECK (type <> 'correction' OR (target_id IS NOT NULL AND char_length(reason) >= 3)),
  CHECK (type <> 'undo' OR target_id IS NOT NULL),
  CHECK (amount_paise IS NULL OR amount_paise > 0)
);

CREATE INDEX events_by_customer ON events (shop_id, customer_id, at DESC);
CREATE INDEX events_by_target ON events (shop_id, target_id) WHERE target_id IS NOT NULL;

CREATE TABLE promises (
  shop_id       text NOT NULL REFERENCES shops(id),
  event_id      text NOT NULL,
  customer_id   text NOT NULL REFERENCES customers(id),
  amount_paise  bigint NOT NULL CHECK (amount_paise > 0),
  due_at        timestamptz NOT NULL,
  kept          boolean,                          -- derived at read time, cached for lists
  PRIMARY KEY (shop_id, event_id),
  FOREIGN KEY (shop_id, event_id) REFERENCES events (shop_id, id) ON DELETE RESTRICT
);

CREATE TABLE messages (
  shop_id       text NOT NULL REFERENCES shops(id),
  event_id      text NOT NULL,
  customer_id   text NOT NULL REFERENCES customers(id),
  channel       text NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'print')),
  body          text NOT NULL,
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'blocked')),
  sent_at       timestamptz,
  PRIMARY KEY (shop_id, event_id),
  FOREIGN KEY (shop_id, event_id) REFERENCES events (shop_id, id) ON DELETE RESTRICT
);

CREATE TABLE suppliers (
  id            text PRIMARY KEY,
  shop_id       text NOT NULL REFERENCES shops(id),
  name          text NOT NULL,
  phone         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE supplier_events (
  shop_id       text NOT NULL REFERENCES shops(id),
  seq           bigint NOT NULL,
  id            text NOT NULL,
  type          supplier_event_type NOT NULL,
  at            timestamptz NOT NULL,
  actor         text NOT NULL,
  supplier_id   text NOT NULL REFERENCES suppliers(id),
  amount_paise  bigint NOT NULL CHECK (amount_paise > 0),
  note          text,
  reason        text,
  prev_hash     char(64) NOT NULL,
  hash          char(64) NOT NULL,
  PRIMARY KEY (shop_id, seq),
  UNIQUE (shop_id, id),
  CHECK (type <> 'writeoff' OR char_length(reason) >= 3)
);

-- Hints the on-device matcher learns per shop ("mukkaal" → 250, "ravi" → Ravi Kumar).
-- Not money: losing these only makes the app ask one more question.
CREATE TABLE hot_words (
  shop_id       text NOT NULL REFERENCES shops(id),
  phrase        text NOT NULL,
  phrase_norm   text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('customer', 'item', 'amount', 'phrase')),
  target_id     text,
  hits          integer NOT NULL DEFAULT 0 CHECK (hits >= 0),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shop_id, phrase_norm, kind)
);

-- Pilot dashboard. Derived metrics are snapshots for graphs; the source of truth stays `events`.
CREATE TABLE pilot_metrics (
  shop_id           text NOT NULL REFERENCES shops(id),
  day               date NOT NULL,
  entries           integer NOT NULL DEFAULT 0,
  voice_entries     integer NOT NULL DEFAULT 0,
  corrections       integer NOT NULL DEFAULT 0,
  undos             integer NOT NULL DEFAULT 0,
  asks              integer NOT NULL DEFAULT 0,   -- clarification questions asked
  avg_confidence    numeric(4,3),
  time_saved_min    integer,
  PRIMARY KEY (shop_id, day)
);

-- Hard append-only guard at the database level. The API never issues UPDATE/DELETE,
-- and the trigger makes that a property of the schema rather than a convention.
CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger rows are append-only (%)', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER events_no_update BEFORE UPDATE OR DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER supplier_events_no_update BEFORE UPDATE OR DELETE ON supplier_events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

COMMIT;
