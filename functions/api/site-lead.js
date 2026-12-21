import { json, todayKey } from '../../lib/core.js';

// Demo requests from the forms on getpricewink.com. Public (no passcode), write-only: it never returns saved data.
const ORIGINS = new Set(['https://www.getpricewink.com', 'https://getpricewink.com']);
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const MAX_NEW_PER_HOUR = 40;

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin') || '';
  if (!ORIGINS.has(origin)) return json({ error: 'Not allowed' }, 403);
  const head = { 'access-control-allow-origin': origin };
  const raw = await request.text();
  if (raw.length > 4000) return json({ error: 'Too large' }, 413, head);
  let b; try { b = JSON.parse(raw); } catch { return json({ error: 'Bad request' }, 400, head); }
  if (!b || typeof b !== 'object') return json({ error: 'Bad request' }, 400, head);
  const name = clip(b.business, 90), phone = digits(b.phone), town = clip(b.town, 60), plan = clip(b.plan, 60), link = clip(b.link, 200);
  if (!name || phone.length !== 10) return json({ error: 'Missing details' }, 400, head);
  const from = { home: 'homepage', demo: 'demo page', options: 'plans page' }[b.from] || 'website';
  const at = new Date().toISOString(), today = todayKey();
  const text = link ? 'Sent their Facebook page: ' + link : plan ? 'Asked about ' + plan + ' (' + from + ')' : 'Asked for a free demo (' + from + ')';

  const { results } = await env.DB.prepare("SELECT id, data, updated FROM items WHERE collection = 'leads'").all();
  let found = null, recent = 0;
  for (const r of results || []) {
    let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (d.webAt && Date.now() - Date.parse(d.webAt) < 36e5) recent++;
    if (!found && digits(d.phone) === phone) found = { id: r.id, d };
  }
  if (found) {
    const d = found.d, log = Array.isArray(d.log) ? d.log : [];
    const last = log[log.length - 1];
    if (last && last.text === text && Date.now() - Date.parse(last.at) < 6e5) return json({ ok: true }, 200, head);
    d.log = [...log, { at, text }].slice(-40);
    if (link && !d.link && /^(https?:\/\/)?([\w-]+\.)*facebook\.com\//i.test(link)) d.link = link.startsWith('http') ? link : 'https://' + link;
    if (!link) { d.webAt = at; d.webAsk = plan; d.web = true; d.remind = today; }
    await env.DB.prepare("UPDATE items SET data = ?, updated = datetime('now') WHERE collection = 'leads' AND id = ?").bind(JSON.stringify(d), found.id).run();
    return json({ ok: true }, 200, head);
  }
  if (recent >= MAX_NEW_PER_HOUR) return json({ error: 'Busy' }, 429, head);
  const nice = `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}`;
  const data = { name, trade: '', town, phone: nice, owner: '', first: '', site: '', target: /ads|leads/i.test(plan) ? 'ads' : 'website', ads: '', status: '', called: false, notes: '', tip: '', order: 0, web: true, webAt: at, webAsk: plan, remind: today, log: [{ at, text }] };
  await env.DB.prepare("INSERT OR IGNORE INTO items (collection, id, data) VALUES ('leads', ?, ?)").bind('web-' + phone, JSON.stringify(data)).run();
  return json({ ok: true }, 200, head);
}
