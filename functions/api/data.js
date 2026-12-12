import { json, loadItems, loadStripe, loadCalendar, summarize, PLAN, todayKey } from '../../lib/core.js';

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: 'The database is not connected to this site yet.' }, 503);
  const [items, stripe, calendar] = await Promise.all([loadItems(env), loadStripe(env), loadCalendar(env)]);
  return json({
    today: todayKey(),
    plan: PLAN,
    items,
    summary: summarize(items, stripe),
    stripe: { configured: stripe.configured, error: stripe.error || null, charges: (stripe.charges || []).filter((c) => c.status === 'succeeded' && c.amount > 0).map((c) => ({ id: c.id, amount: c.amount, gross: c.gross, fee: c.fee, created: c.created, name: c.name, email: c.email })) },
    calendar,
  });
}
