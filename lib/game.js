// Shared game rules for the API: the daily clock, puzzle picking and result counting.

// Everyone plays the same puzzle, and a new one starts at midnight in this time zone.
export const TZ = 'America/Chicago';
export const LAUNCH = '2026-12-18'; // puzzle #1
// Below this many votes, a day's results come from the estimate instead of the votes.
export const MIN_VOTES = 5;

export const LABELS = {
  debate: 'Settle the debate',
  habits: 'Habits',
  wild: 'Wildcards',
  spicy: 'Spicy Saturday',
  holiday: 'Holiday special',
};
// Category for days with no hand-picked puzzle, by weekday (Sunday first).
const WEEK = ['debate', 'habits', 'wild', 'debate', 'habits', 'wild', 'spicy'];

const ymd = d =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// Today's puzzle number and the seconds until the next one, in the game's time zone.
// n is 0 the day before launch: the warm-up, when people answer day #1's questions.
export function clock(now = new Date()) {
  const n = Math.max(0, Math.round((Date.parse(ymd(now)) - Date.parse(LAUNCH)) / 864e5) + 1);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = t => +parts.find(p => p.type === t).value;
  const secondsLeft = 86400 - (get('hour') * 3600 + get('minute') * 60 + get('second'));
  return { n, secondsLeft };
}

const dateOf = n => new Date(Date.parse(LAUNCH) + (n - 1) * 864e5).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();

// Seeded random numbers, so a day's pick is the same no matter who asks first.
const rng = seed => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const PUZZLE_SQL = `SELECT p.n, p.date, p.category, p.est,
    a.text AS qa, a.group_name AS an, a.est_yes AS pa,
    b.text AS qb, b.group_name AS bn, b.est_yes AS pb
  FROM puzzles p JOIN questions a ON a.id = p.q_a JOIN questions b ON b.id = p.q_b
  WHERE p.n = ?`;

// The puzzle for day n. Days without one get a random pair from that weekday's category,
// saved so it never changes afterwards.
export async function getPuzzle(db, n) {
  const row = await db.prepare(PUZZLE_SQL).bind(n).first();
  if (row) return row;
  const date = dateOf(n), category = WEEK[weekday(date)];
  const { results } = await db
    .prepare('SELECT id FROM questions WHERE category = ? AND active = 1 ORDER BY id')
    .bind(category).all();
  if (results.length < 2) throw new Error(`Not enough active ${category} questions`);
  const r = rng(n * 7919 + 13);
  const i = Math.floor(r() * results.length);
  let j = Math.floor(r() * (results.length - 1));
  if (j >= i) j++;
  await db
    .prepare('INSERT OR IGNORE INTO puzzles (n, date, category, q_a, q_b) VALUES (?, ?, ?, ?, ?)')
    .bind(n, date, category, results[i].id, results[j].id).run();
  return db.prepare(PUZZLE_SQL).bind(n).first();
}

// Whole percentages for [both, a only, b only, neither] that add up to exactly 100.
function percents(counts, total) {
  const raw = counts.map(c => (c / total) * 100), out = raw.map(Math.floor);
  let left = 100 - out.reduce((s, x) => s + x, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

// The day's breakdown from votes, or an estimate while there are too few.
export async function results(db, puzzle) {
  const c = await db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(a * b), 0) AS both, COALESCE(SUM(a * (1 - b)), 0) AS ao,
      COALESCE(SUM((1 - a) * b), 0) AS bo
    FROM votes WHERE n = ?`).bind(puzzle.n).first();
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
  n: p.n, date: p.date, cat: p.category, label: LABELS[p.category] || p.category,
  spicy: p.category === 'spicy', qa: p.qa, an: p.an, qb: p.qb, bn: p.bn,
});

// One-way hash of the device id and puzzle number: one vote per phone per day,
// without being able to link a phone's answers across days.
export async function voterId(device, n) {
  const data = new TextEncoder().encode(`${device}:${n}:overlap`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export const validDevice = d => typeof d === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d);

// Local testing can ask for any day with ?n=; the live site always uses the real clock.
export const isLocal = request => ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);

export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
