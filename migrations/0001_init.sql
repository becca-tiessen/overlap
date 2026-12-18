-- Questions: the pool. Each one stands alone; puzzles pair two from the same category.
CREATE TABLE questions (
  id         TEXT PRIMARY KEY,           -- short slug, e.g. 'hot-dog-sandwich'
  category   TEXT NOT NULL,              -- debate | habits | wild | spicy | holiday
  text       TEXT NOT NULL,              -- the yes/no question
  group_name TEXT NOT NULL,              -- who says yes, e.g. 'Hot dog sandwichists'
  est_yes    REAL NOT NULL DEFAULT 0.4,  -- rough share who say yes, used only for estimates
  active     INTEGER NOT NULL DEFAULT 1  -- 0 = never pick for new puzzles
);

-- Puzzles: which pair runs on which day. Filled ahead for launch week; after that
-- each day's random pick is saved the first time it's needed, so it never changes.
CREATE TABLE puzzles (
  n        INTEGER PRIMARY KEY,          -- puzzle number, #1 = launch day
  date     TEXT NOT NULL UNIQUE,         -- YYYY-MM-DD in the game's time zone
  category TEXT NOT NULL,
  q_a      TEXT NOT NULL REFERENCES questions(id),
  q_b      TEXT NOT NULL REFERENCES questions(id),
  est      TEXT                          -- optional JSON [both, a only, b only, neither] used until enough votes
);

-- Votes: one anonymous row per phone per puzzle. `voter` is a one-way hash of a random
-- device id and the puzzle number, so votes can't be linked across days.
CREATE TABLE votes (
  n          INTEGER NOT NULL,
  voter      TEXT NOT NULL,
  a          INTEGER NOT NULL CHECK (a IN (0, 1)),
  b          INTEGER NOT NULL CHECK (b IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (n, voter)
);

-- Guesses: one anonymous row per phone per puzzle, kept for future crowd stats.
CREATE TABLE guesses (
  n          INTEGER NOT NULL,
  voter      TEXT NOT NULL,
  guess      INTEGER NOT NULL CHECK (guess BETWEEN 0 AND 100),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (n, voter)
);
