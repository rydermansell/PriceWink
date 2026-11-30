import { json, safeEqual, cfg, loadItems, loadStripe, loadCalendar, summarize } from '../../lib/core.js';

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
  const followUps = items.leads.filter((l) => ['sent', 'interested', 'callback'].includes(l.status)).length;
  return json({
    monthLabel: s.monthLabel, thisMonth: s.thisMonth, lastMonth: s.lastMonth, goal: s.goal, goalPct: s.goalPct,
    label: 'Monthly revenue', lastLabel: s.lastLabel, spark: s.months.map((m) => m.total), activeClients: s.activeClients, mrr: s.mrr, coldDeals: s.coldDeals, callsToday, followUps,
    next: next ? { title: next.title, start: next.start } : null,
    updated: new Date().toISOString(),
  });
}
