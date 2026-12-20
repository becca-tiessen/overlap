// POST /api/vote: an anonymous yes/no vote on a pair of questions.
//   After launch: { device, n, a, b } for tomorrow's pair. Each day's result is final once it starts.
//   Before launch: { device, pair, a, b } for one of week one's pairs (the survey).
import { clock, getPuzzle, surveyPairs, voterId, validDevice, isLocal, json } from '../../lib/game.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { device, n, a, b } = body || {};
  if (!validDevice(device) || ![0, 1].includes(a) || ![0, 1].includes(b)) {
    return json({ error: 'Bad request' }, 400);
  }
  const c = await clock(env.DB);
  let pair;
  if (c.prelaunch) {
    pair = body.pair;
    const open = (await surveyPairs(env.DB)).some(p => p.pair === pair);
    if (!Number.isInteger(pair) || !open) return json({ error: 'That question isn’t open' }, 409);
  } else {
    if (!Number.isInteger(n)) return json({ error: 'Bad request' }, 400);
    if (n !== c.n + 1 && !isLocal(request)) return json({ error: 'Voting for that day is closed' }, 409);
    pair = (await getPuzzle(env.DB, n, c.launch)).pair;
  }
  const res = await env.DB
    .prepare('INSERT OR IGNORE INTO votes (pair, voter, a, b) VALUES (?, ?, ?, ?)')
    .bind(pair, await voterId(device, pair), a, b).run();
  return json({ ok: true, counted: res.meta.changes === 1 });
}
