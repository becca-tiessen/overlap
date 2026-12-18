// GET /api/day: today's puzzle with its results, tomorrow's questions, and time left.
import { clock, getPuzzle, results, shape, isLocal, json } from '../../lib/game.js';

export async function onRequestGet({ request, env }) {
  const c = clock();
  let n = c.n;
  const asked = new URL(request.url).searchParams.get('n');
  if (asked && isLocal(request)) n = Math.max(0, parseInt(asked, 10) || 0);
  try {
    // Before launch there's no puzzle yet, only day #1's questions to answer.
    if (n === 0) {
      return json({ warmup: true, tomorrow: shape(await getPuzzle(env.DB, 1)), secondsLeft: c.secondsLeft });
    }
    const today = await getPuzzle(env.DB, n);
    const tomorrow = await getPuzzle(env.DB, n + 1);
    return json({
      today: { ...shape(today), ...(await results(env.DB, today)) },
      tomorrow: shape(tomorrow),
      secondsLeft: c.secondsLeft,
    });
  } catch (err) {
    return json({ error: 'Could not load the puzzle' }, 500);
  }
}
