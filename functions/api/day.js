// GET /api/day: today's puzzle with its results, tomorrow's questions, and time left.
// Before launch: the survey of week one's questions instead.
import { clock, getPuzzle, results, surveyPairs, shape, isLocal, json } from '../../lib/game.js';

export async function onRequestGet({ request, env }) {
  try {
    const c = await clock(env.DB);
    let n = c.n;
    const asked = new URL(request.url).searchParams.get('n');
    if (asked && c.launch && isLocal(request)) n = Math.max(1, parseInt(asked, 10) || 1);
    else if (c.prelaunch) {
      return json({ prelaunch: true, launch: c.launch, survey: await surveyPairs(env.DB), secondsLeft: c.secondsLeft });
    }
    const today = await getPuzzle(env.DB, n, c.launch);
    const tomorrow = await getPuzzle(env.DB, n + 1, c.launch);
    return json({
      today: { ...shape(today), ...(await results(env.DB, today, c.n)) },
      tomorrow: shape(tomorrow),
      secondsLeft: c.secondsLeft,
    });
  } catch (err) {
    return json({ error: 'Could not load the puzzle' }, 500);
  }
}
