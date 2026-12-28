// Shared server logic for dash.getpricewink.com
export const TZ = 'America/New_York';
import { LEADS_SEED } from './leads-seed.js';
export const COLLECTIONS = ['clients', 'deals', 'payments', 'tasks', 'renewals', 'leads', 'calls', 'dms', 'settings'];
export const PLAN = { GOAL: 1000, MONTHLY: 99, SETUP: 249, FOUND_PRICE: 199, FOUNDING: 3, TAX: 0.25 };
export const STAGE_ODDS = { 'Lead': 0.1, 'Pitched': 0.2, 'Demo sent': 0.35, 'Deciding': 0.6 };

// ---------- settings (accepts the secret names as they were typed in Cloudflare) ----------
export function cfg(env) {
  const pick = (...names) => { for (const n of names) if (env[n]) return String(env[n]).trim(); return ''; };
  return {
    PASSCODE: pick('PASSCODE', 'Passcode', 'passcode'),
    WIDGET_KEY: pick('WIDGET_KEY', 'WIDGET-KEY', 'Widget Key', 'widget_key'),
    STRIPE_KEY: pick('STRIPE_KEY', 'Stripe Key', 'STRIPE-KEY', 'stripe_key'),
    GCAL_ICS: pick('GCAL_ICS', 'GCAL-ICS', 'Gcal ICS', 'gcal_ics'),
  };
}

// ---------- responses ----------
export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

// ---------- auth ----------
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

export function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export const SESSION_DAYS = 30;
export async function makeSession(env) {
  const { PASSCODE } = cfg(env);
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  return `${exp}.${await hmac(PASSCODE, 'pw-session:' + exp)}`;
}

export async function validSession(request, env) {
  const { PASSCODE } = cfg(env);
  if (!PASSCODE) return false;
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)pw_s=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = decodeURIComponent(m[1]).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(PASSCODE, 'pw-session:' + exp));
}

// ---------- storage ----------
// One-time import of the old Call List into "leads". A marker row stops it from ever re-importing.
async function importLeadsOnce(env) {
  const done = await env.DB.prepare("SELECT 1 FROM items WHERE collection = 'meta' AND id = 'leads-imported'").first();
  if (done) return;
  const stmts = LEADS_SEED.map(({ id, ...data }) => env.DB.prepare('INSERT OR IGNORE INTO items (collection, id, data) VALUES (?, ?, ?)').bind('leads', id, JSON.stringify(data)));
  stmts.push(env.DB.prepare("INSERT OR IGNORE INTO items (collection, id, data) VALUES ('meta', 'leads-imported', ?)").bind(JSON.stringify({ at: new Date().toISOString(), count: LEADS_SEED.length })));
  await env.DB.batch(stmts);
}

export async function loadItems(env) {
  await importLeadsOnce(env);
  const out = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
  const { results } = await env.DB.prepare('SELECT collection, id, data, updated FROM items').all();
  for (const r of results || []) {
    if (!out[r.collection]) continue;
    try { out[r.collection].push({ id: r.id, ...JSON.parse(r.data), _updated: r.updated }); } catch { /* skip bad row */ }
  }
  return out;
}

// ---------- time helpers (everything shown in New York time) ----------
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
export function nyParts(ms) {
  const p = {};
  for (const x of partsFmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
const tzOffset = (ms) => { const p = nyParts(ms); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; };
export function nyToUtc(y, mo, d, h = 0, mi = 0, s = 0) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = guess - tzOffset(guess);
  t = guess - tzOffset(t);
  return t;
}
export const monthKey = (ms) => { const p = nyParts(ms); return `${p.y}-${String(p.mo).padStart(2, '0')}`; };
export const todayKey = (ms = Date.now()) => { const p = nyParts(ms); return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
const dayIndex = (dateKey) => Math.round(Date.UTC(+dateKey.slice(0, 4), +dateKey.slice(5, 7) - 1, +dateKey.slice(8, 10)) / 86400000);

// ---------- Stripe (read-only key) ----------
async function stripeGet(env, path) {
  const r = await fetch('https://api.stripe.com/v1/' + path, { headers: { authorization: 'Bearer ' + cfg(env).STRIPE_KEY } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body.error && body.error.message) || 'Stripe returned ' + r.status);
  return body.data || [];
}
export async function loadStripe(env) {
  if (!cfg(env).STRIPE_KEY) return { configured: false, charges: [], subs: [] };
  try {
    // Ask Stripe for each charge's balance transaction so we get the real amount after fees.
    // If the key can't read balance transactions, fall back to Stripe's standard card fee (2.9% + 30¢).
    const [charges, subs] = await Promise.all([
      stripeGet(env, 'charges?limit=100&expand[]=data.balance_transaction').catch(() => stripeGet(env, 'charges?limit=100')),
      stripeGet(env, 'subscriptions?limit=100&status=all'),
    ]);
    return {
      configured: true,
      charges: charges.map((c) => {
        const gross = c.amount / 100, refunded = (c.amount_refunded || 0) / 100;
        const bt = c.balance_transaction && typeof c.balance_transaction === 'object' ? c.balance_transaction : null;
        const fee = bt ? bt.fee / 100 : (c.status === 'succeeded' ? Math.round((gross * 0.029 + 0.30) * 100) / 100 : 0);
        const net = Math.round((gross - fee - refunded) * 100) / 100;
        return { id: c.id, amount: net, gross: Math.round((gross - refunded) * 100) / 100, fee, feeExact: !!bt, status: c.status, created: c.created * 1000, name: (c.billing_details && c.billing_details.name) || c.description || '', email: String((c.billing_details && c.billing_details.email) || c.receipt_email || '').toLowerCase() };
      }),
      subs: subs.map((s) => {
        let mrr = 0;
        for (const it of (s.items && s.items.data) || []) {
          const pr = it.price || it.plan || {};
          const rec = pr.recurring || {};
          const iv = rec.interval || pr.interval || 'month';
          const n = rec.interval_count || pr.interval_count || 1;
          let amt = ((pr.unit_amount != null ? pr.unit_amount : pr.amount) || 0) * (it.quantity || 1) / 100;
          amt = iv === 'year' ? amt / 12 / n : iv === 'week' ? amt * 52 / 12 / n : iv === 'day' ? amt * 365 / 12 / n : amt / n;
          mrr += amt;
        }
        return { status: s.status, mrr };
      }),
    };
  } catch (e) {
    return { configured: true, error: String(e.message || e), charges: [], subs: [] };
  }
}

// ---------- Google Calendar (private iCal address) ----------
const unescapeText = (s) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
function parseIcsDate(prop, value) {
  // returns { allDay, key (local wall-clock key), y,mo,d,h,mi,s, utc (ms) }
  const v = value.trim();
  const y = +v.slice(0, 4), mo = +v.slice(4, 6), d = +v.slice(6, 8);
  if (/VALUE=DATE(?!-)/.test(prop) || v.length === 8) {
    return { allDay: true, y, mo, d, h: 0, mi: 0, s: 0, key: v.slice(0, 8), utc: nyToUtc(y, mo, d) };
  }
  const h = +v.slice(9, 11), mi = +v.slice(11, 13), s = +v.slice(13, 15) || 0;
  if (v.endsWith('Z')) {
    const utc = Date.UTC(y, mo - 1, d, h, mi, s);
    const p = nyParts(utc);
    return { allDay: false, ...p, key: `${p.y}${String(p.mo).padStart(2, '0')}${String(p.d).padStart(2, '0')}T${String(p.h).padStart(2, '0')}${String(p.mi).padStart(2, '0')}`, utc };
  }
  // TZID or floating: treated as New York time (every calendar here is New York)
  return { allDay: false, y, mo, d, h, mi, s, key: v.slice(0, 13), utc: nyToUtc(y, mo, d, h, mi, s) };
}

export function parseIcs(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let cur = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { exdates: new Set() }; continue; }
    if (line === 'END:VEVENT') { if (cur) events.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const prop = line.slice(0, i), val = line.slice(i + 1), name = prop.split(';')[0];
    if (name === 'SUMMARY') cur.title = unescapeText(val);
    else if (name === 'LOCATION') cur.location = unescapeText(val);
    else if (name === 'UID') cur.uid = val;
    else if (name === 'STATUS') cur.status = val;
    else if (name === 'DTSTART') cur.start = parseIcsDate(prop, val);
    else if (name === 'DTEND') cur.end = parseIcsDate(prop, val);
    else if (name === 'RRULE') cur.rrule = Object.fromEntries(val.split(';').map((kv) => kv.split('=')));
    else if (name === 'RECURRENCE-ID') cur.recurrenceId = parseIcsDate(prop, val).key;
    else if (name === 'EXDATE') for (const x of val.split(',')) cur.exdates.add(parseIcsDate(prop, x).key);
  }
  return events;
}

const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function occurrences(ev, fromMs, toMs, overridden) {
  const st = ev.start;
  if (!st) return [];
  const dur = ev.end ? ev.end.utc - st.utc : (st.allDay ? 86400000 : 3600000);
  const mk = (y, mo, d) => {
    const key = st.allDay ? `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`
      : `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}T${String(st.h).padStart(2, '0')}${String(st.mi).padStart(2, '0')}`;
    const utc = st.allDay ? nyToUtc(y, mo, d) : nyToUtc(y, mo, d, st.h, st.mi, st.s);
    return { key, utc, dateKey: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
  };
  if (!ev.rrule) {
    const o = mk(st.y, st.mo, st.d);
    return [{ ...o, end: o.utc + dur }];
  }
  const r = ev.rrule, freq = r.FREQ, interval = +(r.INTERVAL || 1), count = r.COUNT ? +r.COUNT : Infinity;
  const until = r.UNTIL ? parseIcsDate(r.UNTIL.length === 8 ? 'VALUE=DATE' : '', r.UNTIL).utc + (r.UNTIL.length === 8 ? 86399999 : 0) : Infinity;
  const days = (r.BYDAY ? r.BYDAY.split(',').map((x) => WD.indexOf(x.replace(/^[+-]?\d+/, ''))) : null);
  const startIdx = dayIndex(`${st.y}-${String(st.mo).padStart(2, '0')}-${String(st.d).padStart(2, '0')}`);
  const startWeekMon = startIdx - ((new Date(startIdx * 86400000).getUTCDay() + 6) % 7);
  const out = [];
  let n = 0;
  for (let k = 0; k < 4000; k++) {
    const idx = startIdx + k;
    const dt = new Date(idx * 86400000);
    const y = dt.getUTCFullYear(), mo = dt.getUTCMonth() + 1, d = dt.getUTCDate(), wd = dt.getUTCDay();
    let hit = false;
    if (freq === 'DAILY') hit = k % interval === 0 && (!days || days.includes(wd));
    else if (freq === 'WEEKLY') {
      const wk = Math.floor((idx - startWeekMon) / 7);
      hit = wk % interval === 0 && (days ? days.includes(wd) : wd === new Date(startIdx * 86400000).getUTCDay());
    } else if (freq === 'MONTHLY') hit = d === st.d && ((y - st.y) * 12 + (mo - st.mo)) % interval === 0;
    else if (freq === 'YEARLY') hit = d === st.d && mo === st.mo && (y - st.y) % interval === 0;
    else break;
    if (!hit) continue;
    const o = mk(y, mo, d);
    if (o.utc > until || n >= count) break;
    n++;
    if (ev.exdates.has(o.key) || overridden.has(o.key)) continue;
    if (o.utc > toMs) break;
    if (o.utc + dur >= fromMs) out.push({ ...o, end: o.utc + dur });
  }
  return out;
}

export async function loadCalendar(env, days = 7) {
  if (!cfg(env).GCAL_ICS) return { configured: false, events: [] };
  try {
    const r = await fetch(cfg(env).GCAL_ICS, { cf: { cacheTtl: 120 } });
    if (!r.ok) throw new Error('Calendar link returned ' + r.status);
    const evs = parseIcs(await r.text());
    const from = Date.now(), to = from + days * 86400000;
    const overrides = new Map();
    for (const e of evs) if (e.recurrenceId) { if (!overrides.has(e.uid)) overrides.set(e.uid, new Set()); overrides.get(e.uid).add(e.recurrenceId); }
    const out = [];
    for (const e of evs) {
      if (e.status === 'CANCELLED') continue;
      const ov = e.recurrenceId ? new Set() : (overrides.get(e.uid) || new Set());
      const ev = e.recurrenceId ? { ...e, rrule: null } : e;
      for (const o of occurrences(ev, from, to, ov)) {
        if (o.utc > to || o.end < from) continue;
        out.push({ id: (e.uid || '') + ':' + o.key, title: e.title || '(No title)', location: e.location || '', allDay: !!e.start.allDay, start: e.start.allDay ? o.dateKey : new Date(o.utc).toISOString(), end: new Date(o.end).toISOString(), sort: o.utc });
      }
    }
    out.sort((a, b) => a.sort - b.sort);
    return { configured: true, events: out.slice(0, 120).map(({ sort, ...e }) => e) };
  } catch (e) {
    return { configured: true, error: String(e.message || e), events: [] };
  }
}

// ---------- the numbers ----------
export function summarize(items, stripe, now = Date.now()) {
  const num = (v) => Number(v) || 0;
  const round = (v) => Math.round(v * 100) / 100;
  const cur = monthKey(now);
  const p = nyParts(now);
  const prevMs = nyToUtc(p.mo === 1 ? p.y - 1 : p.y, p.mo === 1 ? 12 : p.mo - 1, 15, 12);
  const prev = monthKey(prevMs);
  const okCharges = (stripe.charges || []).filter((c) => c.status === 'succeeded');
  const incomeIn = (key) => items.payments.filter((x) => (x.month || String(x.date || '').slice(0, 7)) === key).reduce((a, x) => a + num(x.amount), 0)
    + okCharges.filter((c) => monthKey(c.created) === key).reduce((a, c) => a + c.amount, 0);
  const months = [];
  for (let i = 5; i >= 0; i--) {
    let y = p.y, mo = p.mo - i;
    while (mo < 1) { mo += 12; y--; }
    const key = `${y}-${String(mo).padStart(2, '0')}`;
    months.push({ month: key, total: round(incomeIn(key)) });
  }
  const monthName = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', timeZone: TZ });
  const manualAll = items.payments.reduce((a, x) => a + num(x.amount), 0);
  const stripeAll = okCharges.reduce((a, c) => a + c.amount, 0);
  const active = items.clients.filter((c) => (c.status || 'Active') === 'Active');
  // A client with a later "monthly starts" date isn't counted as recurring until that date.
  const billing = active.filter((c) => !c.billFrom || String(c.billFrom) <= todayKey(now));
  const mrr = billing.reduce((a, c) => a + num(c.monthly), 0);
  const main = (items.settings || []).find((x) => x.id === 'main') || {};
  const goal = num(main.goal) > 0 ? num(main.goal) : PLAN.GOAL;
  const open = items.deals.filter((d) => STAGE_ODDS[d.stage] != null);
  const today = dayIndex(todayKey(now));
  const ageOf = (d) => (d.lastTouch ? Math.max(0, today - dayIndex(d.lastTouch)) : null);
  const thisMonth = round(incomeIn(cur)), lastMonth = round(incomeIn(prev));
  const liveSubs = (stripe.subs || []).filter((s) => ['active', 'past_due', 'trialing'].includes(s.status));
  const since = now - 30 * 86400000;
  return {
    monthLabel: monthName(now), lastLabel: monthName(prevMs),
    thisMonth, lastMonth, change: round(thisMonth - lastMonth),
    goal, goalPct: Math.round((thisMonth / goal) * 100),
    months,
    earnedAll: round(manualAll + stripeAll), earnedStripe: round(stripeAll), taxReserve: Math.round((manualAll + stripeAll) * PLAN.TAX),
    mrr, activeClients: active.length, payingClients: billing.filter((c) => num(c.monthly) > 0).length,
    pipelineMrr: Math.round(open.reduce((a, d) => a + num(d.monthly) * STAGE_ODDS[d.stage], 0)), openDeals: open.length,
    foundingLeft: Math.max(0, PLAN.FOUNDING - items.clients.filter((c) => c.founding === true).length),
    followups: open.map((d) => ({ id: d.id, name: d.name, stage: d.stage, next: d.next || '', days: ageOf(d) }))
      .sort((a, b) => (b.days == null ? 1e9 : b.days) - (a.days == null ? 1e9 : a.days)),
    coldDeals: open.filter((d) => { const a = ageOf(d); return a == null || a >= 5; }).length,
    stripe: {
      mrr: Math.round(liveSubs.reduce((a, s) => a + s.mrr, 0)),
      activeSubs: liveSubs.filter((s) => s.status !== 'past_due').length,
      pastDue: (stripe.subs || []).filter((s) => s.status === 'past_due' || s.status === 'unpaid').length,
      failed30: (stripe.charges || []).filter((c) => c.status === 'failed' && c.created >= since).length,
      payments: okCharges.length,
      feesAll: round(okCharges.reduce((a, c) => a + (c.fee || 0), 0)),
      feesThisMonth: round(okCharges.filter((c) => monthKey(c.created) === cur).reduce((a, c) => a + (c.fee || 0), 0)),
      feesExact: okCharges.every((c) => c.feeExact),
    },
  };
}

// Everything customers have paid, before Stripe fees, added up by day. Totals only, safe to film.
export function totalMade(items, stripe) {
  const byDay = new Map();
  const add = (day, amount) => { if (day && amount > 0) byDay.set(day, (byDay.get(day) || 0) + amount); };
  for (const p of items.payments) add(String(p.date || (p.month ? p.month + '-01' : '')).slice(0, 10), Number(p.amount) || 0);
  for (const c of stripe.charges || []) if (c.status === 'succeeded') add(todayKey(c.created), Number(c.gross ?? c.amount) || 0);
  let sum = 0;
  const points = [...byDay.keys()].sort().map((day) => { sum += byDay.get(day); return { day, total: Math.round(sum * 100) / 100 }; });
  return { total: Math.round(sum * 100) / 100, points, today: todayKey() };
}
