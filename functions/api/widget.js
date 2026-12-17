import { json, safeEqual, cfg, loadItems, loadStripe, loadCalendar, summarize, nyParts, todayKey } from '../../lib/core.js';

// Running total of revenue by day for a month (YYYY-MM): manual payments by their date (or the 1st if only a month) plus Stripe charges.
function daily(items, stripe, key, upto) {
  const [y, m] = key.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const add = new Array(days).fill(0);
  for (const p of items.payments) {
    const d = String(p.date || '');
    const mk = p.month || d.slice(0, 7);
    if (mk !== key) continue;
    const day = d.startsWith(key) ? Number(d.slice(8, 10)) || 1 : 1;
    add[Math.min(days, day) - 1] += Number(p.amount) || 0;
  }
  for (const c of (stripe.charges || [])) {
    if (c.status !== 'succeeded') continue;
    const t = todayKey(c.created);
    if (t.slice(0, 7) === key) add[Number(t.slice(8, 10)) - 1] += c.amount;
  }
  let run = 0; const out = add.map((v) => Math.round((run += v) * 100) / 100);
  return { days, points: upto ? out.slice(0, upto) : out };
}

// Headline numbers for the home-screen widget. Needs ?key= matching WIDGET_KEY; never returns names of clients or deals.
export async function onRequestGet({ request, env }) {
  const key = new URL(request.url).searchParams.get('key') || '';
  const WK = cfg(env).WIDGET_KEY;
  if (!WK || !safeEqual(key, WK)) {
    await new Promise((r) => setTimeout(r, 400));
    return json({ error: 'Bad widget key' }, 401);
  }
  const [items, stripe, cal] = await Promise.all([loadItems(env), loadStripe(env), loadCalendar(env, 2)]);
  const s = summarize(items, stripe);
  const next = cal.events.find((e) => !e.allDay && Date.parse(e.start) > Date.now());
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const callsToday = items.calls.filter((c) => c.at && new Date(c.at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === today).length;
  const now = nyParts(Date.now());
  const curKey = `${now.y}-${String(now.mo).padStart(2, '0')}`;
  const prevKey = now.mo === 1 ? `${now.y - 1}-12` : `${now.y}-${String(now.mo - 1).padStart(2, '0')}`;
  const cur = daily(items, stripe, curKey, now.d), prev = daily(items, stripe, prevKey);
  const followUps = items.leads.filter((l) => ['sent', 'info', 'interested', 'callback'].includes(l.status)).length;
  return json({
    monthLabel: s.monthLabel, thisMonth: s.thisMonth, lastMonth: s.lastMonth, goal: s.goal, goalPct: s.goalPct,
    label: 'Monthly revenue', lastLabel: s.lastLabel, spark: s.months.map((m) => m.total), activeClients: s.activeClients, mrr: s.mrr, coldDeals: s.coldDeals, callsToday, followUps, daily: cur.points, daysInMonth: cur.days, lastDaily: prev.points,
    next: next ? { title: next.title, start: next.start } : null,
    updated: new Date().toISOString(),
  });
}
