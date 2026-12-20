-- Launch on any date: a launch-date setting, hand-picked pairs queued by category, and
-- votes tied to a pair (so answers given before launch count for whichever day it lands on).
-- This also clears the test days, votes and plays from the first test launch.

DROP TABLE votes;
DROP TABLE plays;
DROP TABLE puzzles;

-- Settings. 'launch_date' (YYYY-MM-DD, Central time) is puzzle #1; no value means pre-launch.
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Pairs of questions. Hand-picked ones wait in the queue (used_n is empty); each day takes the
-- next one in its weekday's category. Days with nothing queued get a random pair, saved here too.
CREATE TABLE pairs (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,                       -- debate | habits | wild | spicy
  q_a      TEXT NOT NULL REFERENCES questions(id),
  q_b      TEXT NOT NULL REFERENCES questions(id),
  est      TEXT,                                -- optional JSON [both, a only, b only, neither]
  used_n   INTEGER UNIQUE,                      -- the day it ran on, once used
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE puzzles (
  n        INTEGER PRIMARY KEY,
  date     TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  pair     INTEGER NOT NULL REFERENCES pairs(id),
  q_a      TEXT NOT NULL REFERENCES questions(id),
  q_b      TEXT NOT NULL REFERENCES questions(id),
  est      TEXT,
  qa_text TEXT, an TEXT, qb_text TEXT, bn TEXT,  -- wording as players saw it
  result TEXT, result_votes INTEGER, result_estimate INTEGER, result_saved_at TEXT
);

-- One anonymous vote per phone per pair. `voter` is a one-way hash of the phone's random id
-- and the pair, so votes can't be linked across pairs.
CREATE TABLE votes (
  pair       INTEGER NOT NULL REFERENCES pairs(id),
  voter      TEXT NOT NULL,
  a          INTEGER NOT NULL CHECK (a IN (0, 1)),
  b          INTEGER NOT NULL CHECK (b IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pair, voter)
);

CREATE TABLE plays (
  n          INTEGER NOT NULL,
  player     TEXT NOT NULL,
  guess      INTEGER CHECK (guess BETWEEN 0 AND 100),
  points     INTEGER,
  voted      INTEGER NOT NULL DEFAULT 0,
  shared     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (n, player)
);
CREATE INDEX plays_player ON plays (player, n);

-- The first week's queue: pairs that look unrelated, so any overlap is a surprise.
-- Week one always uses the first 2 debate, 2 habits, 2 wild and 1 spicy pair, in this order.
INSERT INTO pairs (category, q_a, q_b) VALUES
  ('debate', 'pineapple-people',  'tattooed'),
  ('debate', 'diagonal-cutters',  'plane-clappers'),
  ('habits', 'bed-makers',        'cold-pizza-eaters'),
  ('habits', 'car-singers',       'pet-voicers'),
  ('wild',   'oldest-siblings',   'inbox-hoarders'),
  ('wild',   'romantics',         'passport-holders'),
  ('spicy',  'phone-snoopers',    'star-sign-daters');
