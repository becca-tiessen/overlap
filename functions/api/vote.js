// POST /api/vote { device, n, a, b }: an anonymous vote on tomorrow's two questions.
// Votes are only accepted for tomorrow, so each day's results are final once it starts.
import { clock, voterId, validDevice, isLocal, json } from '../../lib/game.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { device, n, a, b } = body || {};
  if (!validDevice(device) || !Number.isInteger(n) || ![0, 1].includes(a) || ![0, 1].includes(b)) {
    return json({ error: 'Bad request' }, 400);
  }
  if (n !== clock().n + 1 && !isLocal(request)) {
    return json({ error: 'Voting for that day is closed' }, 409);
  }
  const voter = await voterId(device, n);
  const res = await env.DB
    .prepare('INSERT OR IGNORE INTO votes (n, voter, a, b) VALUES (?, ?, ?, ?)')
    .bind(n, voter, a, b).run();
  return json({ ok: true, counted: res.meta.changes === 1 });
}
