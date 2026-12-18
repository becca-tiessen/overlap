// POST /api/submit { device, kind, text, group?, contact?, n? }: a question idea or feedback.
import { playerId, validDevice, json } from '../../lib/game.js';

const LIMIT_PER_DAY = 20;
const clip = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { device, kind } = body || {};
  const text = clip(body?.text, kind === 'question' ? 200 : 2000);
  if (!validDevice(device) || !['question', 'feedback'].includes(kind) || text.length < 3) {
    return json({ error: 'Bad request' }, 400);
  }
  const player = await playerId(device);
  const recent = await env.DB
    .prepare("SELECT COUNT(*) AS c FROM submissions WHERE player = ? AND created_at > datetime('now', '-1 day')")
    .bind(player).first();
  if (recent.c >= LIMIT_PER_DAY) return json({ error: 'Too many today. Try again tomorrow.' }, 429);

  await env.DB.prepare(`INSERT INTO submissions (kind, text, group_name, contact, n, user_agent, player)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(kind, text, clip(body.group, 60) || null, clip(body.contact, 200) || null,
      Number.isInteger(body.n) ? body.n : null,
      kind === 'feedback' ? clip(request.headers.get('user-agent'), 300) : null, player)
    .run();
  return json({ ok: true });
}
