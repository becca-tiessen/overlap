-- Keep a permanent record of each day: the exact wording players saw, and the
-- result they were scored against, so later edits never change past days.
ALTER TABLE puzzles ADD COLUMN qa_text TEXT;
ALTER TABLE puzzles ADD COLUMN an TEXT;
ALTER TABLE puzzles ADD COLUMN qb_text TEXT;
ALTER TABLE puzzles ADD COLUMN bn TEXT;
ALTER TABLE puzzles ADD COLUMN result TEXT;           -- JSON [both, a only, b only, neither] as shown
ALTER TABLE puzzles ADD COLUMN result_votes INTEGER;  -- how many votes it was based on
ALTER TABLE puzzles ADD COLUMN result_estimate INTEGER; -- 1 if it was the estimate
ALTER TABLE puzzles ADD COLUMN result_saved_at TEXT;

UPDATE puzzles SET
  qa_text = (SELECT text FROM questions WHERE id = q_a),
  an      = (SELECT group_name FROM questions WHERE id = q_a),
  qb_text = (SELECT text FROM questions WHERE id = q_b),
  bn      = (SELECT group_name FROM questions WHERE id = q_b);

-- Plays: one row per player per day, for return rate, streaks, scores and shares.
-- `player` is a one-way hash of the phone's random id that stays the same across days.
-- It is never stored with vote answers: votes stay unlinkable from day to day.
DROP TABLE guesses;
CREATE TABLE plays (
  n          INTEGER NOT NULL,
  player     TEXT NOT NULL,
  guess      INTEGER CHECK (guess BETWEEN 0 AND 100),
  points     INTEGER,
  voted      INTEGER NOT NULL DEFAULT 0, -- answered tomorrow's questions (not what they answered)
  shared     INTEGER NOT NULL DEFAULT 0, -- tapped Share
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (n, player)
);
CREATE INDEX plays_player ON plays (player, n);
