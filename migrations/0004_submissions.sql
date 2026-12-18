-- Question ideas and feedback from players.
CREATE TABLE submissions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL CHECK (kind IN ('question', 'feedback')),
  text       TEXT NOT NULL,          -- the suggested question, or the feedback
  group_name TEXT,                   -- for questions: who says yes, if they gave it
  contact    TEXT,                   -- optional email for a reply
  n          INTEGER,                -- the puzzle day they were on
  user_agent TEXT,                   -- browser, for bug reports
  player     TEXT NOT NULL,          -- anonymous player id, to limit spam
  status     TEXT NOT NULL DEFAULT 'new', -- new | read | used | ignored
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX submissions_player ON submissions (player, created_at);
