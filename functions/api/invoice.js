import { json, cfg } from '../../lib/core.js';

// Create and email a Stripe invoice: { email, name, amount, description }.
// Needs a Stripe key that can write Customers, Invoices and Invoice items.
async function stripe(env, method, path, params) {
  const body = params ? new URLSearchParams(params).toString() : undefined;
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { authorization: 'Bearer ' + cfg(env).STRIPE_KEY, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
    body,
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (out.error && out.error.message) || 'Stripe returned ' + r.status;
    const e = new Error(r.status === 403 || /permission/i.test(msg) ? 'Your Stripe key can only read. Give it write access to Customers, Invoices and Invoice items (see the steps in chat).' : msg);
    throw e;
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  if (!cfg(env).STRIPE_KEY) return json({ error: 'Stripe isn’t connected yet.' }, 400);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const email = String(b.email || '').trim().toLowerCase();
  const name = String(b.name || '').trim().slice(0, 120);
  const description = String(b.description || 'PriceWink').trim().slice(0, 200);
  const cents = Math.round(Number(b.amount) * 100);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Add the client’s email first.' }, 400);
  if (!(cents >= 100 && cents <= 1000000)) return json({ error: 'Amount must be between $1 and $10,000.' }, 400);
  try {
    const found = await stripe(env, 'GET', 'customers?limit=1&email=' + encodeURIComponent(email));
    const customer = (found.data && found.data[0]) || await stripe(env, 'POST', 'customers', { email, name });
    const inv = await stripe(env, 'POST', 'invoices', { customer: customer.id, collection_method: 'send_invoice', days_until_due: '7', auto_advance: 'true', description });
    await stripe(env, 'POST', 'invoiceitems', { customer: customer.id, invoice: inv.id, amount: String(cents), currency: 'usd', description });
    const fin = await stripe(env, 'POST', `invoices/${inv.id}/finalize`, {});
    await stripe(env, 'POST', `invoices/${inv.id}/send`, {});
    return json({ ok: true, url: fin.hosted_invoice_url, number: fin.number });
  } catch (e) {
    return json({ error: String(e.message || e) }, 502);
  }
}
