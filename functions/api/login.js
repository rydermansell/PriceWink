import { json, makeSession, safeEqual, SESSION_DAYS, cfg } from '../../lib/core.js';

export async function onRequestPost({ request, env }) {
  if (!cfg(env).PASSCODE) return json({ error: 'The passcode has not been set up in Cloudflare yet.' }, 503);
  let body = {};
  try { body = await request.json(); } catch { /* empty */ }
  if (!safeEqual(String(body.passcode || '').trim(), cfg(env).PASSCODE)) {
    await new Promise((r) => setTimeout(r, 600));
    return json({ error: 'That passcode is not right.' }, 401);
  }
  const cookie = `pw_s=${encodeURIComponent(await makeSession(env))}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
  return json({ ok: true }, 200, { 'set-cookie': cookie });
}
