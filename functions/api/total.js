import { json, loadItems, loadStripe, totalMade } from '../../lib/core.js';

// The filming screen (/total). Sends totals only: no names, emails or single payments ever leave this route.
export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: 'The database is not connected to this site yet.' }, 503);
  const [items, stripe] = await Promise.all([loadItems(env), loadStripe(env)]);
  if (stripe.configured && stripe.error) return json({ error: 'Stripe did not answer, so the total would be wrong.' }, 502);
  return json(totalMade(items, stripe));
}
