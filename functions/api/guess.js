// POST /api/guess { device, n, guess }: an anonymous record of today's guess, for future crowd stats.
import { clock, voterId, validDevice, isLocal, json } from '../../lib/game.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { device, n, guess } = body || {};
  if (!validDevice(device) || !Number.isInteger(n) || !Number.isInteger(guess) || guess < 0 || guess > 100) {
    return json({ error: 'Bad request' }, 400);
  }
  if (n !== clock().n && !isLocal(request)) return json({ error: 'That puzzle is over' }, 409);
  const voter = await voterId(device, n);
  await env.DB
    .prepare('INSERT OR IGNORE INTO guesses (n, voter, guess) VALUES (?, ?, ?)')
    .bind(n, voter, guess).run();
  return json({ ok: true });
}
