// Shared game rules for the API: the daily clock, puzzle picking and result counting.

// Everyone plays the same puzzle, and a new one starts at midnight in this time zone.
export const TZ = 'America/Chicago';
// Below this many votes, a day's results come from the estimate instead of the votes.
export const MIN_VOTES = 5;

export const LABELS = {
  debate: 'Settle the debate',
  habits: 'Habits',
  wild: 'Wildcards',
  spicy: 'Spicy Saturday',
  holiday: 'Holiday special',
};
// Each day's category, by weekday (Sunday first).
const WEEK = ['debate', 'habits', 'wild', 'debate', 'habits', 'wild', 'spicy'];
// Any 7 days in a row use each weekday once, so week one takes this many pairs of each.
const WEEK_ONE = { debate: 2, habits: 2, wild: 2, spicy: 1 };

const ymd = d =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// The launch date (puzzle #1), from the settings table. Empty means not launched yet.
export async function launchDate(db) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'launch_date'").first();
  return /^\d{4}-\d{2}-\d{2}$/.test(row?.value || '') ? row.value : null;
}

// Today's puzzle number and the seconds until the next one, in the game's time zone.
// Before the launch date (or with none set), n is 0: the pre-launch survey.
export async function clock(db, now = new Date()) {
  const launch = await launchDate(db);
  const days = launch ? Math.round((Date.parse(ymd(now)) - Date.parse(launch)) / 864e5) : -1;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = t => +parts.find(p => p.type === t).value;
  const secondsLeft = 86400 - (get('hour') * 3600 + get('minute') * 60 + get('second'));
  return { launch, n: days >= 0 ? days + 1 : 0, prelaunch: days < 0, secondsLeft };
}

const dateOf = (n, launch) => new Date(Date.parse(launch) + (n - 1) * 864e5).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();

// Seeded random numbers, so a day's pick is the same no matter who asks first.
const rng = seed => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const PUZZLE_SQL = `SELECT p.n, p.date, p.category, p.est, p.pair,
    p.result, p.result_votes, p.result_estimate, p.qa_text IS NOT NULL AS saved,
    COALESCE(p.qa_text, a.text) AS qa, COALESCE(p.an, a.group_name) AS an, a.est_yes AS pa,
    COALESCE(p.qb_text, b.text) AS qb, COALESCE(p.bn, b.group_name) AS bn, b.est_yes AS pb
  FROM puzzles p JOIN questions a ON a.id = p.q_a JOIN questions b ON b.id = p.q_b
  WHERE p.n = ?`;

// The puzzle for day n. A new day takes the next queued pair in its weekday's category,
// or a random pair if none is queued. Either way it's saved, so it never changes.
export async function getPuzzle(db, n, launch) {
  const row = await db.prepare(PUZZLE_SQL).bind(n).first();
  if (row) {
    // The first time a day is shown, save its wording so later edits never change it.
    if (!row.saved) {
      await db.prepare('UPDATE puzzles SET qa_text = ?, an = ?, qb_text = ?, bn = ? WHERE n = ? AND qa_text IS NULL')
        .bind(row.qa, row.an, row.qb, row.bn, n).run();
    }
    return row;
  }
  const date = dateOf(n, launch), category = WEEK[weekday(date)];
  const next = await db
    .prepare('SELECT id FROM pairs WHERE category = ? AND used_n IS NULL ORDER BY id LIMIT 1')
    .bind(category).first();
  if (next) {
    await db.prepare('UPDATE pairs SET used_n = ? WHERE id = ? AND used_n IS NULL').bind(n, next.id).run();
  } else {
    // Skip questions used in the last two weeks, unless that leaves too few.
    let { results } = await db.prepare(`SELECT id FROM questions WHERE category = ? AND active = 1
        AND id NOT IN (SELECT q_a FROM puzzles WHERE n > ? UNION SELECT q_b FROM puzzles WHERE n > ?) ORDER BY id`)
      .bind(category, n - 14, n - 14).all();
    if (results.length < 2) {
      ({ results } = await db.prepare('SELECT id FROM questions WHERE category = ? AND active = 1 ORDER BY id')
        .bind(category).all());
    }
    if (results.length < 2) throw new Error(`Not enough active ${category} questions`);
    const r = rng(n * 7919 + 13);
    const i = Math.floor(r() * results.length);
    let j = Math.floor(r() * (results.length - 1));
    if (j >= i) j++;
    await db.prepare('INSERT OR IGNORE INTO pairs (category, q_a, q_b, used_n) VALUES (?, ?, ?, ?)')
      .bind(category, results[i].id, results[j].id, n).run();
  }
  await db.prepare(`INSERT OR IGNORE INTO puzzles (n, date, category, pair, q_a, q_b, est)
      SELECT ?, ?, ?, id, q_a, q_b, est FROM pairs WHERE used_n = ?`)
    .bind(n, date, category, n).run();
  return getPuzzle(db, n, launch);
}

// Before launch: the pairs week one will use, so testers can answer them ahead of time.
export async function surveyPairs(db) {
  const out = [];
  for (const [category, k] of Object.entries(WEEK_ONE)) {
    const { results } = await db.prepare(`SELECT p.id AS pair, p.category, a.text AS qa, b.text AS qb
        FROM pairs p JOIN questions a ON a.id = p.q_a JOIN questions b ON b.id = p.q_b
        WHERE p.category = ? AND p.used_n IS NULL ORDER BY p.id LIMIT ?`).bind(category, k).all();
    out.push(...results);
  }
  return out;
}

// Whole percentages for [both, a only, b only, neither] that add up to exactly 100.
function percents(counts, total) {
  const raw = counts.map(c => (c / total) * 100), out = raw.map(Math.floor);
  let left = 100 - out.reduce((s, x) => s + x, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

// How much of a circle it is, and the points for a guess (same rules as the page).
export const circle = r => { const d = 2 * r[0] + r[1] + r[2]; return d ? Math.round((2 * r[0] / d) * 100) : 0; };
export const points = (r, guess) => Math.max(0, 100 - 4 * Math.abs(circle(r) - guess));

// The day's result. Voting for a day closes when it starts, so from then on the result is
// final: the first time it's shown, it's saved and never recalculated.
export async function results(db, puzzle, todayN) {
  if (puzzle.result) {
    return { r: JSON.parse(puzzle.result), votes: puzzle.result_votes, estimate: !!puzzle.result_estimate };
  }
  const out = await count(db, puzzle);
  if (puzzle.n <= todayN) {
    await db.prepare(`UPDATE puzzles SET result = ?, result_votes = ?, result_estimate = ?,
        result_saved_at = datetime('now') WHERE n = ? AND result IS NULL`)
      .bind(JSON.stringify(out.r), out.votes, out.estimate ? 1 : 0, puzzle.n).run();
  }
  return out;
}

async function count(db, puzzle) {
  const c = await db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(a * b), 0) AS both, COALESCE(SUM(a * (1 - b)), 0) AS ao,
      COALESCE(SUM((1 - a) * b), 0) AS bo
    FROM votes WHERE pair = ?`).bind(puzzle.pair).first();
  const total = c.total || 0;
  if (total >= MIN_VOTES) {
    return { r: percents([c.both, c.ao, c.bo, total - c.both - c.ao - c.bo], total), votes: total, estimate: false };
  }
  let r = puzzle.est ? JSON.parse(puzzle.est) : null;
  if (!r) {
    const both = puzzle.pa * puzzle.pb;
    r = percents([both, puzzle.pa - both, puzzle.pb - both, 1 - puzzle.pa - puzzle.pb + both], 1);
  }
  return { r, votes: total, estimate: true };
}

export const shape = p => ({
  n: p.n, pair: p.pair, date: p.date, cat: p.category, label: LABELS[p.category] || p.category,
  spicy: p.category === 'spicy', qa: p.qa, an: p.an, qb: p.qb, bn: p.bn,
});

const sha = async text => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
};
// For votes: a different id for every pair, so a phone votes once per pair but its answers
// can't be linked from one pair to another.
export const voterId = (device, pair) => sha(`${device}:pair${pair}:venn`);
// For plays: the same id every day, for return rate and streaks. Never stored with vote answers.
export const playerId = device => sha(`${device}:player:overlap`);

export const validDevice = d => typeof d === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d);

// Local testing can ask for any day with ?n=; the live site always uses the real clock.
export const isLocal = request => ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);

export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
