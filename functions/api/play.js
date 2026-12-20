// POST /api/play { device, n, guess?, voted?, shared? }: what a player did today, anonymously.
// Records the guess (and its points), and whether they voted or shared, never how they voted.
import { clock, getPuzzle, results, points, playerId, validDevice, isLocal, json } from '../../lib/game.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { device, n, guess, voted, shared } = body || {};
  const hasGuess = guess !== undefined;
  if (!validDevice(device) || !Number.isInteger(n) || n < 1
      || (hasGuess && (!Number.isInteger(guess) || guess < 0 || guess > 100))) {
    return json({ error: 'Bad request' }, 400);
  }
  const c = await clock(env.DB);
  if (c.prelaunch || (n !== c.n && !isLocal(request))) return json({ error: 'That puzzle is over' }, 409);

  let pts = null;
  if (hasGuess) pts = points((await results(env.DB, await getPuzzle(env.DB, n, c.launch), c.n)).r, guess);
  const player = await playerId(device);
  await env.DB.prepare(`INSERT INTO plays (n, player, guess, points, voted, shared) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (n, player) DO UPDATE SET
        guess = COALESCE(plays.guess, excluded.guess),
        points = COALESCE(plays.points, excluded.points),
        voted = MAX(plays.voted, excluded.voted),
        shared = MAX(plays.shared, excluded.shared),
        updated_at = datetime('now')`)
    .bind(n, player, hasGuess ? guess : null, pts, voted ? 1 : 0, shared ? 1 : 0).run();
  return json({ ok: true });
}
