'use strict';
const TZ = 'America/New_York';
const STAGES = ['Lead', 'Pitched', 'Demo sent', 'Deciding', 'Won'];
const STAGE_COLOR = { 'Lead': 'var(--muted)', 'Pitched': 'var(--blue)', 'Demo sent': 'var(--purple)', 'Deciding': 'var(--orange)', 'Won': 'var(--green)' };
const PLAN = { GOAL: 1000, MONTHLY: 99, SETUP: 249, FOUND_PRICE: 199, CHURN: 0.03, CALL_GOAL: 20 };
const OUTCOMES = [
  ['noanswer', 'No answer', 'phone', 't-gray'],
  ['voicemail', 'Voicemail', 'voicemail', 't-gray'],
  ['callback', 'Call back', 'clock', 't-orange'],
  ['sent', 'Sent preview', 'send', 't-blue'],
  ['info', 'Sent info', 'msg', 't-blue'],
  ['interested', 'Interested', 'flame', 't-y'],
  ['won', 'Signed up', 'trophy', 't-green'],
  ['no', 'Not interested', 'ban', 't-red'],
];
const OUT = Object.fromEntries(OUTCOMES.map((o) => [o[0], o]));
const REACHED = new Set(['callback', 'sent', 'info', 'interested', 'won', 'no']);
const FOLLOW = new Set(['sent', 'info', 'interested', 'callback']);
const RETRY = new Set(['noanswer', 'voicemail']);
const SITE = { none: ['No website', 't-red'], facebook: ['Facebook only', 't-orange'], weak: ['Weak site', 't-y'], site: ['Has website', 't-gray'], '': ['Website?', 't-gray'] };
const ADS = { broken: ['Ads broken', 't-red'], none: ['No ads', 't-orange'], boosting: ['Only boosting', 't-y'], stopped: ['Ads stopped', 't-y'], running: ['Ads running', 't-gray'], '': ['Ads?', 't-gray'] };
const ADS_PICK = [['broken', 'Running, targeting broken'], ['none', 'No ads'], ['boosting', 'Only boosting posts'], ['stopped', 'Used to run, stopped'], ['running', 'Running, look fine']];
// What PriceWink sells: name, setup, monthly.
const PACKAGES = [['Get Found', 249, 99], ['Get Leads (Meta ads)', 0, 200], ['Meta ads + AI texting', 0, 300], ['Full Growth', 249, 349]];
const TARGET = [['website', 'Website'], ['ads', 'Meta ads']];
// Where the business was found. Ryder adds Facebook finds by hand (order 400), the researched list came from Google.
const SOURCE = [['facebook', 'Facebook'], ['google', 'Google'], ['website', 'My website'], ['other', 'Other']];
const SOURCE_NAME = Object.fromEntries(SOURCE);
const sourceOf = (l) => (SOURCE_NAME[l.source] ? l.source : /^web-/.test(l.id || '') ? 'website' : Number(l.order) === 400 ? 'facebook' : 'google');
const targetOf = (l) => (l.target === 'ads' ? 'ads' : 'website');

const $ = (id) => document.getElementById(id);
const money = (v) => '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + name); s.append(u); return s; };
const svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtTime = (d) => new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const monthLabel = (key, long) => new Date(key + '-15T12:00:00Z').toLocaleDateString('en-US', { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined, timeZone: 'UTC' });
const initials = (name) => String(name || '?').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
const avatar = (name) => h('span', 'avatar', initials(name));
const daysSince = (iso) => { if (!iso) return null; const t = Date.parse(iso); return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 864e5)); };
const ago = (d) => d == null ? '' : d === 0 ? 'today' : d === 1 ? '1 day ago' : d + ' days ago';
const telOf = (p) => { let t = String(p || '').replace(/[^\d+]/g, ''); if (/^\d{10}$/.test(t)) t = '+1' + t; return t; };
const fitOf = (l) => { const m = String(l.tip || '').match(/^Fit (\d+)\/10/); return m ? +m[1] : null; };
const tipBody = (l) => String(l.tip || '').replace(/^Fit \d+\/10( so far)?( \([^)]*\))?\.\s*/, '');
const siteGroup = (s) => (s === 'none' || s === 'facebook') ? 'nosite' : s === 'weak' ? 'weak' : s === 'site' ? 'site' : '';
// Follow-up timing: how many days after the last touch each status comes back up.
const DUE_AFTER = { sent: 3, info: 2, interested: 2, callback: 1, voicemail: 2, noanswer: 2 };
const dayDiff = (key) => Math.round((Date.parse(key + 'T12:00:00Z') - Date.parse(dayKey(Date.now()) + 'T12:00:00Z')) / 864e5);
const dueIn = (l) => { if (l.remind && !['won', 'no'].includes(l.status || '')) return dayDiff(l.remind); const n = DUE_AFTER[l.status || '']; if (n == null) return null; const d = daysSince(l.updatedAt); return d == null ? 0 : n - d; };
const isDue = (l) => { const x = dueIn(l); return x != null && x <= 0; };
const DEFAULT_PREVIEW = 'https://www.getpricewink.com';
const goalNow = () => (state && state.summary.goal) || PLAN.GOAL;
const callGoal = () => Number(settings().callGoal) || PLAN.CALL_GOAL;
const dmGoal = () => Number(settings().dmGoal) || 10;
const settings = () => (state && state.items.settings.find((x) => x.id === 'main')) || {};

let state = null, simRate = 2, tab = 'home', leadFilter = 'todo', siteFilter = '', sourceFilter = '', query = '', showCount = 30;

// ---------- data ----------
async function load() {
  $('refresh').classList.add('spin');
  try {
    const r = await fetch('/api/data', { credentials: 'same-origin' });
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not load');
    state = d;
    $('banner').hidden = true;
    render();
  } catch (e) {
    banner('Couldn’t refresh: ' + e.message);
  } finally {
    $('refresh').classList.remove('spin');
  }
}
function banner(t) { const b = $('banner'); b.replaceChildren(icon('bolt'), document.createTextNode(t)); b.hidden = false; }
function toast(t, withUndo) {
  const el = $('toast'); el.replaceChildren(icon('check'), h('span', null, t));
  if (withUndo) { const b = h('button', 'toast-undo', 'Undo'); b.type = 'button'; b.onclick = undo; el.append(b); }
  el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, withUndo ? 8000 : 2600);
}
async function post(body) {
  const r = await fetch('/api/items', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { location.href = '/login'; return false; }
  if (!r.ok) { banner('That didn’t save. Try again.'); return false; }
  return true;
}
// Every change runs inside act(): it remembers what each item looked like before, so one tap on Undo puts it all back.
let group = null, lastGroup = null;
async function act(label, fn) {
  if (group) return fn();
  group = new Map();
  let out;
  try { out = await fn(); } finally {
    const g = group; group = null;
    if (g.size) { lastGroup = g; await load(); toast(label, true); }
  }
  return out;
}
function track(c, id) {
  const k = c + '\u0000' + id;
  if (!group.has(k)) { const row = (state.items[c] || []).find((r) => r.id === id); group.set(k, { c, id, prev: row ? clean(row) : null }); }
}
async function save(c, id, data, label = 'Saved') {
  if (!group) return act(label, () => save(c, id, data));
  track(c, id); return post({ collection: c, id, data });
}
async function remove(c, id, label = 'Removed') {
  if (!group) return act(label, () => remove(c, id));
  track(c, id); return post({ collection: c, id, delete: true });
}
async function undo() {
  const g = lastGroup; lastGroup = null; if (!g) return;
  $('toast').hidden = true;
  for (const { c, id, prev } of [...g.values()].reverse()) await post(prev ? { collection: c, id, data: prev } : { collection: c, id, delete: true });
  await load(); toast('Undone');
}
const clean = (row) => { const o = { ...row }; delete o.id; delete o._updated; return o; };

// ---------- tabs ----------
function setTab(t, push = true) {
  tab = ['home', 'calls', 'pipeline', 'money'].includes(t) ? t : 'home';
  document.querySelectorAll('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== tab; });
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (push) history.replaceState(null, '', '#' + tab);
  window.scrollTo({ top: 0 });
  if (state && tab === 'money') renderSim();
}

// ---------- render ----------
let firstRender = true;
function countUp(el, to, fmt = money) {
  if (!firstRender || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 900;
  const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

function render() {
  const s = state.summary, it = state.items;
  const now = new Date();
  $('today-label').textContent = now.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' });
  $('mh-month').textContent = now.toLocaleDateString('en-US', { timeZone: TZ, month: 'long' });
  $('mh-year').textContent = now.toLocaleDateString('en-US', { timeZone: TZ, year: 'numeric' });
  document.querySelectorAll('.sk').forEach((e) => e.classList.remove('sk'));

  const cs = callStats(it.calls, it.leads);
  const overdue = it.leads.filter(isDue).length;

  // hero
  countUp($('m-total'), s.thisMonth);
  const ch = $('m-change'); ch.replaceChildren();
  ch.append(h('span', s.change >= 0 ? 'up' : 'dn', (s.change < 0 ? '−' : '+') + money(Math.abs(s.change))), document.createTextNode(' vs ' + s.lastLabel));
  if (s.stripe && s.stripe.feesThisMonth > 0) ch.append(document.createTextNode(' · after ' + money(s.stripe.feesThisMonth) + ' in Stripe fees' + (s.stripe.feesExact ? '' : ' (est.)')));
  $('m-goal').textContent = money(s.goal);
  $('m-pct').textContent = s.goalPct + '%';
  requestAnimationFrame(() => { $('m-bar').style.width = Math.min(100, Math.max(0, s.goalPct)) + '%'; });
  $('m-label').textContent = now.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', year: 'numeric' });
  $('pw-mrr').textContent = money(s.mrr) + ' / mo';
  $('pw-clients').textContent = plural(s.activeClients, 'client', 'clients');
  drawMonths(s.months);
  $('rev-total').textContent = money(s.months.reduce((a, m) => a + m.total, 0)) + ' total';

  // stats
  countUp($('k-mrr'), s.mrr);
  $('k-active').textContent = s.payingClients ?? s.activeClients;
  $('k-calls').textContent = cs.today;
  $('k-callgoal').textContent = callGoal();
  drawRing($('k-ring'), cs.today / callGoal());
  const dms = (it.dms || []).filter((d) => dayKey(d.at) === dayKey(Date.now())).length;
  $('k-dms').textContent = dms; $('k-dmgoal').textContent = dmGoal();
  drawRing($('k-dmring'), dms / dmGoal());
  drawSpark(it.calls);
  const ov = $('k-overdue'); ov.textContent = overdue; ov.classList.toggle('bad', overdue > 0);
  countUp($('k-tax'), s.taxReserve);
  $('k-earned').textContent = money(s.earnedAll);
  $('k-founding').textContent = s.foundingLeft ? plural(s.foundingLeft, 'founding spot', 'founding spots') + ' left' : plural(s.activeClients, 'active client', 'active clients');
  renderPath(s, it);

  const nextEv = upcoming(state.calendar)[0];
  const bits = [];
  if (cs.dueCount) bits.push(plural(cs.dueCount, 'follow-up', 'follow-ups') + ' due');
  bits.push(cs.today ? plural(cs.today, 'call', 'calls') + ' today' : 'no calls yet today');
  if (nextEv) bits.push('next: ' + nextEv.e.title.replace(/^Optional\s*·\s*/, '') + (nextEv.now ? ' (now)' : ' at ' + fmtTime(nextEv.e.start)));
  const sub = bits.join(' · '); $('hello-sub').textContent = sub.charAt(0).toUpperCase() + sub.slice(1);

  renderNext(it.leads);
  renderNeeds(it);
  renderCalendar(state.calendar);
  renderTasks(it.tasks);
  renderCalls(cs);
  renderPipeline(it.deals);
  renderClients(it.clients, it.payments);
  renderDomains(it.renewals);
  renderLedger(it.payments);
  renderStripe(state.stripe, s.stripe);
  renderForecast();
  renderPackages();
  renderWins();
  if (tab === 'money') renderSim();
  $('updated').textContent = 'Updated ' + fmtTime(Date.now());
  firstRender = false;
}

function upcoming(cal) {
  if (!cal || !cal.events) return [];
  const t = Date.now();
  return cal.events.filter((e) => !e.allDay && Date.parse(e.end || e.start) > t)
    .map((e) => ({ e, now: Date.parse(e.start) <= t })).slice(0, 5);
}
function until(ms) { const m = Math.max(0, Math.round(ms / 6e4)); if (m < 60) return m + 'm'; const hh = Math.floor(m / 60); return hh < 24 ? hh + 'h ' + (m % 60) + 'm' : Math.round(hh / 24) + 'd'; }

function nextLead(leads) {
  const web = leads.filter(webNew).sort((a, b) => Date.parse(b.webAt) - Date.parse(a.webAt))[0];
  if (web && isDue(web)) return { l: web, why: 'Asked on your website ' + sinceShort(web.webAt) };
  const ov = leads.filter((l) => FOLLOW.has(l.status || '') && isDue(l)).sort((a, b) => (dueIn(a) ?? 0) - (dueIn(b) ?? 0));
  if (ov.length) return { l: ov[0], why: 'Follow-up, ' + OUT[ov[0].status][1].toLowerCase() + ' ' + ago(daysSince(ov[0].updatedAt) ?? 0) };
  const todo = leads.filter((l) => bucket(l) === 'todo' && telOf(l.phone)).sort((a, b) => ((fitOf(b) ?? -1) - (fitOf(a) ?? -1)) || ((a.order || 0) - (b.order || 0)));
  if (todo.length) return { l: todo[0], why: 'Best fit not called yet' + (fitOf(todo[0]) != null ? ', ' + fitOf(todo[0]) + '/10' : '') };
  return ov.length ? { l: ov[0], why: 'Follow-up' } : null;
}

function renderNext(leads) {
  const up = upcoming(state.calendar);
  const cur = up[0];
  if (!state.calendar.configured || !cur) {
    $('nx-title').textContent = state.calendar.configured ? 'Nothing else on the calendar' : 'Calendar not connected';
    $('nx-sub').textContent = state.calendar.configured ? 'Good time for a calling block.' : 'Add your Google Calendar link in Cloudflare.';
    $('nx-when').textContent = '';
  } else {
    const e = cur.e;
    $('nx-title').textContent = e.title.replace(/^Optional\s*·\s*/, '');
    $('nx-sub').textContent = fmtTime(e.start) + (e.end ? ' – ' + fmtTime(e.end) : '') + (/^optional/i.test(e.title) ? ' · business time' : '');
    $('nx-when').textContent = cur.now ? 'now · ' + until(Date.parse(e.end) - Date.now()) + ' left' : 'in ' + until(Date.parse(e.start) - Date.now());
  }
  const el = $('nx-lead'); el.replaceChildren();
  const pick = nextLead(leads);
  if (!pick) { el.append(h('p', 'empty', 'Your call list is empty.')); return; }
  const { l, why } = pick;
  const row = h('div', 'nx-lead'); row.append(avatar(l.name));
  const m = h('div', 'row-m'); m.append(h('div', 'row-t', l.name), h('div', 'row-s', why)); row.append(m);
  el.append(row);
  const acts = h('div', 'nx-act');
  const tel = telOf(l.phone);
  if (tel) { const a = h('a', 'btn call'); a.href = 'tel:' + tel; a.append(icon('phone'), document.createTextNode('Call')); acts.append(a); }
  const sc = h('button', 'btn'); sc.type = 'button'; sc.append(icon('sparkle'), document.createTextNode('Script & info'));
  sc.onclick = () => openLead(l);
  acts.append(sc); el.append(acts);
}

function renderPath(s, it) {
  const goal = goalNow(), total = 10, per = goal / total;
  const have = Math.min(total, Math.floor(s.mrr / per + 1e-9));
  const likely = Math.min(total - have, Math.floor((s.mrr + s.pipelineMrr) / per + 1e-9) - have);
  const el = $('p-dots'); el.replaceChildren();
  for (let i = 0; i < total; i++) { const d = h('i', i < have ? 'on' : i < have + likely ? 'maybe' : ''); d.title = money(per * (i + 1)) + ' a month'; if (firstRender) d.style.animation = `rise .5s ${i * 40}ms cubic-bezier(.2,.7,.2,1) both`; el.append(d); }
  $('p-title').textContent = 'Path to ' + money(goal) + ' a month';
  $('p-have').textContent = money(s.mrr) + ' now';
  const need = Math.max(0, goal - s.mrr);
  const p = $('p-text'); p.replaceChildren();
  if (!need) p.append(document.createTextNode('You’ve passed ' + money(goal) + ' a month in recurring revenue. Raise the goal in Settings.'));
  else p.append(h('b', null, money(need) + ' a month to go.'), document.createTextNode(' That’s ' + plural(Math.ceil(need / 349), 'Full Growth client', 'Full Growth clients') + ' or ' + Math.ceil(need / 99) + ' on Get Found.' + (likely ? ' The pale squares are what your open deals will likely add.' : '')));
  $('k-pipe').textContent = '+' + money(s.pipelineMrr) + '/mo';
  $('k-open').textContent = s.openDeals;
  const wins = it.calls.filter((c) => c.outcome === 'won').length, n = it.calls.length;
  $('p-rate').textContent = n >= 5 ? (wins ? '1 per ' + Math.round(n / wins) + ' calls' : '0 of ' + n) : '—';
}

function drawSpark(calls) {
  const el = $('k-spark'); el.replaceChildren();
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(dayKey(Date.now() - i * 864e5));
  const by = {}; for (const c of calls) { const k = dayKey(c.at); by[k] = (by[k] || 0) + 1; }
  const max = Math.max(callGoal() / 2, ...days.map((d) => by[d] || 0));
  days.forEach((d, i) => { const b = h('i', i === 13 ? 'today' : by[d] ? 'on' : ''); b.title = d + ': ' + (by[d] || 0); el.append(b); requestAnimationFrame(() => { b.style.height = Math.max(2, 22 * (by[d] || 0) / max) + 'px'; }); });
}

function drawRing(svg, frac) {
  svg.replaceChildren();
  const C = 2 * Math.PI * 14;
  svg.append(svgEl('circle', { cx: 18, cy: 18, r: 14, fill: 'none', stroke: 'rgb(var(--k)/.1)', 'stroke-width': 4 }));
  svg.append(svgEl('circle', { cx: 18, cy: 18, r: 14, fill: 'none', stroke: frac >= 1 ? 'var(--green)' : '#FFC933', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': `${Math.max(frac > 0 ? 2 : 0, C * Math.min(1, frac))} ${C}`, transform: 'rotate(-90 18 18)' }));
}

function drawMonths(months) {
  const el = $('c-months'); el.replaceChildren();
  const W = Math.max(240, el.clientWidth), H = 170, M = { t: 26, r: 14, b: 24, l: 14 };
  const max = Math.max(1, ...months.map((m) => m.total)) * 1.1;
  const x = (i) => M.l + (W - M.l - M.r) * i / (months.length - 1), y = (v) => H - M.b - (H - M.t - M.b) * v / max;
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  const defs = svgEl('defs', {});
  const lg = svgEl('linearGradient', { id: 'revl', x1: 0, y1: 0, x2: 1, y2: 0 });
  lg.append(svgEl('stop', { offset: 0, 'stop-color': '#FFC933' }), svgEl('stop', { offset: 1, 'stop-color': '#F2AE00' }));
  const ag = svgEl('linearGradient', { id: 'reva', x1: 0, y1: 0, x2: 0, y2: 1 });
  ag.append(svgEl('stop', { offset: 0, 'stop-color': '#FFC933', 'stop-opacity': '.45' }), svgEl('stop', { offset: 1, 'stop-color': '#FFC933', 'stop-opacity': '0' }));
  const gl = svgEl('filter', { id: 'glow', x: '-20%', y: '-50%', width: '140%', height: '200%' });
  gl.append(svgEl('feGaussianBlur', { stdDeviation: 4 }));
  defs.append(lg, ag, gl); svg.append(defs);
  for (let i = 0; i < months.length; i++) svg.append(svgEl('line', { x1: x(i), x2: x(i), y1: M.t - 6, y2: H - M.b, stroke: 'rgb(var(--k)/.07)' }));
  const pts = months.map((m, i) => [x(i), y(m.total)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  svg.append(svgEl('path', { d: `${d} L${pts.at(-1)[0]},${H - M.b} L${pts[0][0]},${H - M.b}Z`, fill: 'url(#reva)' }));
  const glow = svgEl('path', { d, fill: 'none', stroke: 'url(#revl)', 'stroke-width': 6, opacity: .25, filter: 'url(#glow)' });
  const line = svgEl('path', { d, fill: 'none', stroke: 'url(#revl)', 'stroke-width': 3, 'stroke-linecap': 'round' });
  svg.append(glow, line);
  months.forEach((m, i) => {
    const last = i === months.length - 1;
    if (m.total || last) svg.append(svgEl('circle', { cx: pts[i][0], cy: pts[i][1], r: last ? 4.5 : 3, fill: last ? 'var(--ink)' : 'var(--bg)', stroke: last ? '#FFC933' : 'var(--ink)', 'stroke-width': last ? 3 : 1.5 }));
    if (m.total) { const t = svgEl('text', { x: pts[i][0], y: pts[i][1] - 12, 'text-anchor': last ? 'end' : 'middle', fill: last ? 'var(--ink)' : 'var(--body)', 'font-size': 13, 'font-weight': 600 }); t.textContent = money(m.total); svg.append(t); }
    const l = svgEl('text', { x: pts[i][0], y: H - 4, 'text-anchor': i === 0 ? 'start' : last ? 'end' : 'middle', fill: last ? 'var(--ink)' : 'var(--muted)', 'font-size': 12 }); l.textContent = monthLabel(m.month); svg.append(l);
  });
  el.append(svg);
  if (firstRender) for (const p of [glow, line]) { const len = line.getTotalLength(); p.style.setProperty('--len', len); p.classList.add('draw'); }
}

// ---------- calls ----------
function callStats(calls, leads) {
  const today = dayKey(Date.now());
  const weekAgo = Date.now() - 7 * 864e5;
  const t = calls.filter((c) => dayKey(c.at) === today);
  const w = calls.filter((c) => Date.parse(c.at) >= weekAgo);
  const reached = w.filter((c) => REACHED.has(c.outcome)).length;
  const counts = { due: 0, todo: 0, follow: 0, retry: 0, done: 0, all: leads.length };
  for (const l of leads) { counts[bucket(l)]++; if (isDue(l)) counts.due++; }
  return { today: t.length, week: w.length, reachPct: w.length ? Math.round((reached / w.length) * 100) : null, hot: leads.filter((l) => l.status === 'interested' || l.status === 'won').length, counts, followCount: counts.follow, dueCount: counts.due };
}
function bucket(l) { const st = l.status || ''; if (FOLLOW.has(st)) return 'follow'; if (RETRY.has(st)) return 'retry'; if (st === 'won' || st === 'no') return 'done'; return l.called ? 'retry' : 'todo'; }

// Someone who filled out a form on getpricewink.com and hasn't been answered yet.
const webNew = (l) => l.web === true && !!l.remind && !['won', 'no'].includes(l.status || '');
const sinceShort = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : ago(Math.floor(m / 1440)); };
const webText = (l) => 'Hey, this is Ryder with PriceWink. ' + (l.webAsk && l.webAsk !== 'Not sure' ? 'I saw you asked about the ' + l.webAsk + ' plan for ' + l.name + '. Want me to go over how it works?' : 'I got your request for ' + l.name + ' and I’m starting on your demo. Do you have any pictures of your work you want me to use?');
function scriptFor(l) {
  if (webNew(l)) return { head: 'They asked for this', text: 'Hey, is this the owner of ' + l.name + '? This is Ryder with PriceWink. You just ' + (l.webAsk ? 'asked about our plans' : 'asked for a free demo') + ' on my website, so I wanted to reach out myself. What kind of jobs do you want more of right now?' };
  const st = l.status || '';
  const hi = 'Hi' + (l.first ? ', is this ' + l.first + '?' : ',') + ' this is Ryder, I’m local here in Knoxville. ';
  const n = l.name || 'your business';
  if (st === 'no' || st === 'won') return null;
  if (targetOf(l) === 'ads') return adsScript(l);
  if (FOLLOW.has(st)) return { head: 'Follow-up call', text: 'Hi' + (l.first ? ', is this ' + l.first + '?' : ',') + ' it’s Ryder. I sent over the preview site I built for ' + n + '. Did you get a chance to look? I can have it live with your real prices in a few days.' };
  const ask = ' Can I text it to this number?';
  const offer = { none: 'A full website with quotes and booking built in.', facebook: 'A full website with quotes and booking built in.', weak: 'A rebuilt site with quotes and booking built in.', site: 'The quote and booking tool added to the site they already have. No rebuild.' }[l.site] || '';
  let text = '';
  if (l.site === 'none') text = hi + 'I looked up ' + n + ' on Google and there’s no website on the listing, so people comparing companies can’t see your work or get a price. I’d like to put together a free preview of a site for you where customers get a price and book a time.' + ask;
  else if (l.site === 'facebook') text = hi + 'I found ' + n + ' on Facebook and your reviews are great, but there’s no website, so people searching Google can’t see your work or get a price. I’d like to put together a free preview of a site for you where customers get a price and book a time.' + ask;
  else if (l.site === 'weak') text = hi + 'I was looking at the website for ' + n + ' and I think it’s costing you calls. I’d like to put together a free preview of an upgraded one where customers get a price and book a time.' + ask;
  else if (l.site === 'site') text = hi + 'I was on the website for ' + n + ' and saw customers have to call or fill out a form and wait for a price. I build a tool that plugs into the site you already have: customers get a price range in 30 seconds and book a time, and you get a text. Can I text you a preview made for you?';
  else return { head: 'Before you call', text: 'Check Google Maps for a website, then set the website tag so the right pitch shows up here.' };
  return { head: RETRY.has(st) ? 'Try again' : 'What to say', text, offer };
}
// ---------- Meta ads call scripts ----------
function adsScript(l) {
  const st = l.status || '';
  const n = l.name || 'your business';
  const who = l.first ? 'Hey, is this ' + l.first + '?' : 'Hey, is this the owner?';
  const me = ' This is Ryder.';
  const trade = l.trade ? String(l.trade).toLowerCase() : 'companies';
  const PITCH = { h: 'Pitch', t: 'Well, this might be the perfect call for you. I set up and run Facebook ads for service businesses. The right area, real photos and videos of your jobs, and ads that send people straight to your Messenger, so they’re messaging you instead of filling out a form. Right now I’m running ads for a land clearing company in Florida and a junk removal company in Tennessee.' };
  const CLOSE = { h: 'Close on this call', t: 'I’ll fix the targeting for you for free. You just give me access to your ad account. It takes a minute and I’ll walk you through it right now. Then if you want me to keep running your ads, it’s $200 a month, and your ad budget stays on your own card. Want to get that set up?' };
  const YES = { h: 'If they say yes', t: 'Have them open Ads Manager and read you the long number next to their account name. Send the ad account request from your Business Suite while you’re still on the phone, and have them approve it. Then ask what jobs they want more of, their service area, and to text you 5 to 10 job photos or videos.' };
  const OBJ = [
    { h: '“How much?”', t: '$200 a month for me to run them. There’s normally a $249 setup fee, but I waive it if you start with 3 months. Ad spend is separate and goes straight to Meta on your card. Most people start around $10 to $20 a day.' },
    { h: '“I already have someone”', t: 'No problem. Just have them check what I told you. If it’s still not bringing in work in a few weeks, you’ve got my number.' },
    { h: '“I don’t want to give access”', t: 'Totally get it. You stay the owner and can remove me with one tap whenever you want. I only work on the ads.' },
    { h: '“Send me some info”', t: 'For sure. Is this the best number to text? I’ll send you what I saw and how I’d fix it. (Text it right after you hang up.)' },
  ];
  if (FOLLOW.has(st)) return { head: 'Follow-up call', steps: [
    { h: 'Open', t: (l.first ? 'Hey ' + l.first + ',' : 'Hey,') + ' it’s Ryder, the Facebook ads guy. I wanted to follow up on what we talked about for ' + n + '. Do you want me to go ahead and get your ads fixed and a new one running this week?' },
    CLOSE, YES, ...OBJ ] };
  const S = {
    broken: [
      { h: 'Before you call', t: 'Screenshot their ad showing up for you, so you can text it as proof.' },
      { h: 'Open', t: who + me + ' I came across your ad for ' + n + ' and wanted to give you a heads up. It’s being run wrong. It’s showing up way outside your area. I’m in Tennessee and it showed up for me. Did you know that?' },
      { h: 'What’s wrong', t: 'Let them answer. Then: That usually means the location is set too wide, like the whole state, or it’s set to people interested in your area instead of people who actually live there. So part of what you’re paying is going to people who can’t hire you.' },
      PITCH,
      { h: 'Find the pain', t: 'How many calls or messages are the ads getting you a month right now? And roughly what are you spending? Let them talk. If the answer is “not many,” you’re in.' },
      CLOSE, YES, ...OBJ,
      { h: 'If they want to fix it themselves', t: 'In Ads Manager, open the ad set, go to Location, put in your service area with a mile radius, and set it to people living in or recently in that area. Then: If it’s still not bringing in work in a couple weeks, give me a call.' } ],
    none: [
      { h: 'Open', t: who + me + ' Quick question: are you getting most of your jobs from word of mouth right now?' },
      { h: 'Why you’re calling', t: 'Let them answer. Then: Makes sense. The reason I’m calling is I looked, and you’re not running any Facebook ads, but other ' + trade + ' around you are. People scroll past their ads every day and message them for quotes.' },
      { h: 'Find the pain', t: 'Are you as busy as you want to be, or do you have room for more jobs? If they have room, keep going.' },
      PITCH,
      { h: 'Close on this call', t: 'I’ll set up your first ads for you: real photos of your jobs, your service area, and people message you straight in Messenger. It’s $200 a month for me to run them. There’s normally a $249 setup fee, but I waive it if you start with 3 months. You pick your ad budget. Most people start at $10 to $20 a day. If we start this week, you could have messages coming in next week. Want to try it?' },
      { h: 'If they say yes', t: 'Make sure they have a Facebook Page and an ad account, then get access the same way (ad account number, then approve your request). Ask for their service area, the 2 or 3 jobs they want more of, and 5 to 10 job photos or videos.' },
      ...OBJ ],
    boosting: [
      { h: 'Open', t: who + me + ' I saw you’ve been boosting posts for ' + n + '. Are those bringing in calls?' },
      { h: 'Help first', t: 'Let them answer. Then: Boosting is the easy button, but it’s built for likes and views, not customers. Running it through Ads Manager with messages as the goal usually gets way more people actually reaching out, for the same money.' },
      { h: 'Find the pain', t: 'What are you spending on boosts a month, and how many jobs do you think came from them?' },
      PITCH, CLOSE, YES, ...OBJ ],
    stopped: [
      { h: 'Open', t: who + me + ' I saw ' + n + ' ran some Facebook ads a while back. Mind if I ask why you stopped?' },
      { h: 'Listen, then help', t: 'Usual answers: no leads, too expensive, junk leads, or too busy. Whatever they say: That’s really common, and it’s usually the setup, not Facebook. Wrong area, wrong goal, or forms that bring in junk. Messages from people in your actual area work a lot better.' },
      PITCH, CLOSE, YES, ...OBJ ],
    running: [
      { h: 'Open', t: who + me + ' I saw your ads for ' + n + ' and they look solid. Are they bringing in real jobs, or mostly people kicking tires?' },
      { h: 'Read the answer', t: 'If it’s going great: Awesome, keep it up. Mind if I check back in a couple months? Get the OK to text and move on. If it’s just OK: That’s usually fixable. Most of the time it’s the goal it’s set to, or the photos and video.' },
      { h: 'Offer a free look', t: 'Let me look over your ads for free. If I can’t find anything to improve, no harm done. If I can, I’ll fix it, and if it works I keep running them for $200 a month. Your ad budget stays on your card.' },
      YES, ...OBJ ],
  };
  const steps = S[l.ads || ''];
  if (!steps) return { head: 'Before you call', text: 'Look them up in the Meta Ad Library (facebook.com/ads/library), then pick what you see under “Their Meta ads” so the right script shows up.' };
  return { head: RETRY.has(st) ? 'Try again' : 'What to say', steps };
}
function scriptEl(l) {
  const sc = scriptFor(l);
  if (!sc) return null;
  const say = h('div', 'say'); const hd = h('div', 'say-h'); hd.append(icon('sparkle'), document.createTextNode(sc.head)); say.append(hd);
  if (sc.steps) for (const s of sc.steps) { const b = h('div', 'say-step'); b.append(h('div', 'say-sh', s.h), h('p', null, s.t)); say.append(b); }
  else say.append(h('p', null, sc.text));
  if (sc.offer) say.append(h('p', 'offer', 'Offer: ' + sc.offer));
  return say;
}
function pickRow(label, options, cur, onPick) {
  const w = h('div', 'pick'); w.append(h('span', 'lbl', label));
  const row = h('div', 'pick-row');
  for (const [v, t] of options) { const b = h('button', 'seg mini' + (cur === v ? ' on' : ''), t); b.type = 'button'; b.onclick = () => { row.querySelectorAll('.seg').forEach((x) => x.classList.toggle('on', x === b)); onPick(v); }; row.append(b); }
  w.append(row); return w;
}
function textFor(l) {
  if (webNew(l)) return webText(l);
  const st = l.status || '';
  if (st === 'no' || st === 'won' || !(l.called || st)) return '';
  const hi = 'Hi' + (l.first ? ' ' + l.first : '') + ', ';
  const n = l.name || 'your business';
  if (targetOf(l) === 'ads') {
    if (st === 'sent' || st === 'info' || st === 'interested') return hi + 'it’s Ryder. Just following up on your Facebook ads for ' + n + '. Want me to go ahead and fix your targeting?';
    if (st === 'callback') return hi + 'it’s Ryder, about your Facebook ads for ' + n + '. Is now a good time for a quick call?';
    if (l.ads === 'broken') return hi + 'this is Ryder. I tried calling earlier. Your Facebook ad for ' + n + ' is showing up way outside your area, it showed up for me in Tennessee. Just wanted to give you a heads up. I can fix it for you for free if you want.';
    return hi + 'this is Ryder. I tried calling earlier about getting ' + n + ' more jobs from Facebook. OK if I send you a quick idea?';
  }
  if (st === 'info') return hi + 'it’s Ryder. Just following up on the info I sent over for ' + n + '. Any questions I can answer?';
  if (st === 'sent' || st === 'interested') return hi + 'it’s Ryder. Just following up on the preview site I built for ' + n + '. Did you get a chance to look? I can have it live with your real prices in a few days.';
  if (st === 'callback') return hi + 'it’s Ryder following up about the website for ' + n + '. Is now a good time for a quick call, or is there a better time today?';
  return hi + 'this is Ryder, I’m local here in Knoxville. I tried calling earlier. I put together a free preview of a website for ' + n + ' where customers can get a price and book a time. OK if I text it over?';
}
function mapsUrl(l) { if (/facebook\.com/.test(l.link || '')) return l.link; return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([l.name, String(l.town || '').split('/')[0].trim(), 'TN'].filter(Boolean).join(' ')); }

async function logOutcome(l, outcome) {
  const at = new Date().toISOString();
  await act(l.name + ': ' + OUT[outcome][1], async () => {
    await save('leads', l.id, { ...clean(l), status: outcome, called: true, updatedAt: at, remind: '' });
    await save('calls', uid('c'), { lead: l.id, name: l.name, outcome, at });
  });
}

// Clearing someone off the list without calling them. No call is saved, so call counts stay honest.
const clearLead = (l) => save('leads', l.id, { ...clean(l), status: 'no', updatedAt: new Date().toISOString(), remind: '' }, l.name + ' cleared, no call counted');

function renderCalls(cs) {
  $('c-today').textContent = cs.today;
  $('c-week').textContent = cs.week;
  $('c-reach').textContent = cs.reachPct == null ? '—' : cs.reachPct + '%';
  $('c-hot').textContent = cs.hot;
  for (const k of ['due', 'todo', 'follow', 'retry', 'done', 'all']) $('f-' + k).textContent = cs.counts[k];
  const b = $('calls-badge'); b.hidden = !cs.dueCount; b.textContent = cs.dueCount;
  if (firstRender && cs.dueCount && leadFilter === 'todo') { leadFilter = 'due'; document.querySelectorAll('#lead-filters .seg').forEach((x) => x.classList.toggle('on', x.dataset.f === 'due')); }
  renderLeads();
}

function renderLeads() {
  const el = $('leads'); el.replaceChildren();
  const q = query.trim().toLowerCase();
  let list = state.items.leads.filter((l) => q ? [l.name, l.trade, l.town, l.owner].join(' ').toLowerCase().includes(q) : leadFilter === 'due' ? isDue(l) : (leadFilter === 'all' || bucket(l) === leadFilter));
  // Each row's numbers count what you'd see if you tapped that button, with the other row left as it is.
  const isNeed = (l, w) => !w || (w === 'ads' ? targetOf(l) === 'ads' && l.ads === 'broken' : siteGroup(l.site) === w);
  const isFrom = (l, src) => !src || sourceOf(l) === src;
  const count = (sel, fn) => document.querySelectorAll(sel).forEach((x) => { const b = x.querySelector('b'); if (b) b.textContent = list.filter((l) => fn(l, x)).length; });
  count('#source-filters [data-s]', (l, x) => isFrom(l, x.dataset.s) && isNeed(l, siteFilter));
  count('#site-filters [data-w]', (l, x) => isNeed(l, x.dataset.w) && isFrom(l, sourceFilter));
  list = list.filter((l) => isNeed(l, siteFilter) && isFrom(l, sourceFilter));
  const rank = { interested: 0, callback: 1, sent: 2, info: 2, voicemail: 3, noanswer: 4, won: 5, no: 6 };
  list.sort((a, b) => {
    if (leadFilter === 'due' && !q) return ((rank[a.status] ?? 9) - (rank[b.status] ?? 9)) || ((dueIn(a) ?? 0) - (dueIn(b) ?? 0));
    if (leadFilter === 'todo' && !q) return (webNew(b) - webNew(a)) || ((fitOf(b) ?? -1) - (fitOf(a) ?? -1)) || ((a.order || 0) - (b.order || 0));
    if (leadFilter === 'follow' || leadFilter === 'retry') return ((rank[a.status] ?? 9) - (rank[b.status] ?? 9)) || ((daysSince(b.updatedAt) ?? 0) - (daysSince(a.updatedAt) ?? 0));
    return ((fitOf(b) ?? -1) - (fitOf(a) ?? -1)) || String(a.name).localeCompare(String(b.name));
  });
  if (!list.length) { el.append(h('div', 'card empty', q ? 'No business matches “' + query.trim() + '”.' : leadFilter === 'due' ? 'No follow-ups due. You’re caught up.' : 'Nothing here right now.')); $('more').hidden = true; return; }
  for (const l of list.slice(0, showCount)) el.append(leadCard(l));
  $('more').hidden = list.length <= showCount;
  $('more').textContent = 'Show ' + Math.min(30, list.length - showCount) + ' more';
}

// What happened last, the newest note, and the next step, so a card can be read without opening it.
const shortDate = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
function lastNote(row) {
  const n = (row.log || []).at(-1);
  if (n && n.text) return { when: shortDate(n.at), text: n.text };
  const t = String(row.notes || row.note || '').trim();
  return t ? { when: '', text: t } : null;
}
function nextStep(l, tries) {
  if (webNew(l)) return 'They asked for this, call them first';
  switch (l.status || '') {
    case '': return l.called ? 'Call again' : 'First call';
    case 'noanswer': case 'voicemail': return tries >= 3 ? 'Tried ' + tries + ' times, text them or clear it' : 'Call again';
    case 'callback': return 'Call them back';
    case 'sent': return 'Ask if they looked at the preview';
    case 'info': return 'Ask if they have any questions';
    case 'interested': return 'Ask if they’re ready to start';
    default: return '';
  }
}
function recapLine(label, text, when) {
  const x = h('div', 'rc'); x.append(h('span', 'rc-k', label));
  const t = h('span', 'rc-t'); if (when) t.append(h('b', null, when + ': ')); t.append(document.createTextNode(text)); x.append(t); return x;
}
function recap(l) {
  const box = h('div', 'recap'), st = l.status || '';
  const tries = state.items.calls.filter((c) => c.lead === l.id).length;
  if (st) {
    const d = daysSince(l.updatedAt);
    box.append(recapLine('Last', [OUT[st] ? OUT[st][1] : st, d == null ? '' : shortDate(l.updatedAt) + ' (' + ago(d) + ')', tries > 1 ? tries + ' calls' : ''].filter(Boolean).join(' · ')));
  }
  const n = lastNote(l);
  if (n) box.append(recapLine('Note', n.text, n.when));
  else if (!st && tipBody(l)) box.append(recapLine('Info', tipBody(l)));
  const nx = nextStep(l, tries);
  if (nx) { const x = recapLine('Next', nx); x.classList.add('go'); box.append(x); }
  return box;
}

function leadCard(l) {
  const card = h('article', 'card lead clickable');
  card.addEventListener('click', (e) => { if (!e.target.closest('a,button')) openLead(l); });
  const top = h('div', 'lead-top');
  const fit = fitOf(l);
  if (fit != null) { const f = h('div', 'fit ' + (fit >= 7 ? 'hi' : fit >= 5 ? 'mid' : 'lo')); f.append(h('b', null, String(fit)), h('span', null, 'Fit')); top.append(f); } else top.append(avatar(l.name));
  const m = h('div', 'lead-m');
  m.append(h('div', 'lead-n', l.name), h('div', 'lead-s', [l.trade, l.town].filter(Boolean).join(' · ')));
  top.append(m);
  const st = l.status || '';
  if (st) { const o = OUT[st]; top.append(h('span', 'pill ' + (o ? o[3] : 't-gray'), o ? o[1] : st)); }
  else top.append(webNew(l) ? h('span', 'pill t-y', 'From website') : h('span', 'pill t-gray', 'New'));
  card.append(top);

  const chips = h('div', 'lead-chips');
  if (targetOf(l) === 'ads') { const av = ADS[l.ads || ''] || ADS['']; const ac = h('span', 'chip ' + av[1]); ac.append(icon('bolt'), document.createTextNode(av[0])); chips.append(ac); }
  else { const sv = SITE[l.site || ''] || SITE['']; const sc = h('span', 'chip ' + sv[1]); sc.append(icon('globe'), document.createTextNode(sv[0])); chips.append(sc); }
  { const fc = h('span', 'chip t-gray'); fc.append(icon('search'), document.createTextNode(sourceOf(l) === 'other' ? 'Other source' : 'From ' + SOURCE_NAME[sourceOf(l)])); chips.append(fc); }
  if (l.first || l.owner) { const oc = h('span', 'chip t-gray'); oc.append(icon('users'), document.createTextNode(l.first || String(l.owner).split(/[ ,(]/)[0])); chips.append(oc); }
  if (l.phone) chips.append(h('span', 'chip t-gray num', l.phone));
  const d = daysSince(l.updatedAt);
  const di = dueIn(l);
  if (di != null) { const ac = h('span', 'chip ' + (di <= 0 ? 't-red' : 't-gray')); ac.append(icon('clock'), document.createTextNode(di <= 0 ? 'Follow-up due' + (di < 0 ? ' \u00b7 ' + (-di) + 'd late' : '') : 'Follow up in ' + di + 'd')); chips.append(ac); }
  else if (l.called && d != null) { const ac = h('span', 'chip t-gray'); ac.append(icon('clock'), document.createTextNode(ago(d))); chips.append(ac); }
  card.append(chips);
  const rc = recap(l); if (rc.childNodes.length) card.append(rc);
  card.append(leadActions(l));
  return card;
}
// Their ads in Meta's Ad Library: the saved link to their page's ads, or a search for their name.
const AD_LIB = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US';
const hasAdLink = (l) => /^https:\/\/(www\.)?facebook\.com\/ads\/library\//.test(l.adLink || '');
const adsUrl = (l) => (hasAdLink(l) ? l.adLink : AD_LIB + '&search_type=keyword_exact_phrase&q=' + encodeURIComponent(String(l.name || '').replace(/[,.]?\s*llc\.?$|\.$/i, '')));
function leadActions(l, inSheet) {
  const acts = h('div', inSheet ? 'sheet-acts' : 'lead-acts');
  const tel = telOf(l.phone);
  if (tel) { const a = h('a', 'btn call'); a.href = 'tel:' + tel; a.append(icon('phone'), document.createTextNode('Call')); acts.append(a); }
  const msg = textFor(l);
  if (tel && msg) { const a = h('a', 'btn text'); a.href = 'sms:' + tel + '&body=' + encodeURIComponent(msg); a.append(icon('msg'), document.createTextNode('Text')); acts.append(a); }
  if (tel && !['won', 'no'].includes(l.status || '')) acts.append(previewBtn(l));
  if (targetOf(l) === 'ads') { const ad = h('a', 'btn'); ad.href = adsUrl(l); ad.target = '_blank'; ad.rel = 'noopener'; ad.append(icon('bolt'), document.createTextNode(hasAdLink(l) ? 'See ad' : 'Find ad')); acts.append(ad); }
  const mp = h('a', 'btn' + (inSheet ? '' : ' icon')); mp.href = mapsUrl(l); mp.target = '_blank'; mp.rel = 'noopener'; mp.setAttribute('aria-label', 'Open ' + l.name + ' on the map'); mp.append(icon('pin')); if (inSheet) mp.append(document.createTextNode('Map')); acts.append(mp);
  return acts;
}

// ---------- needs you: everything waiting on Ryder, most urgent first ----------
let needAll = false;
const QUIET = 4; // days before an open deal counts as gone quiet
const plusDays = (n) => dayKey(Date.now() + n * 864e5);
const dealQuiet = (d) => (d.remind ? -dayDiff(d.remind) : d.lastTouch ? -dayDiff(d.lastTouch) - QUIET : 0);
function needsList(it) {
  const out = [];
  const s = state.summary.stripe || {};
  if (s.pastDue) out.push({ w: 0, name: plural(s.pastDue, 'subscription is', 'subscriptions are') + ' past due', sub: 'A card didn’t go through in Stripe', open: () => window.open('https://dashboard.stripe.com/subscriptions?status=past_due', '_blank', 'noopener') });
  for (const r of billRows()) if (r.due && r.late) out.push({ w: 1, n: r.lateBy, name: r.c.name, sub: money(r.due) + ' monthly was due ' + monthLabel(thisMonth()) + ' ' + r.day, open: () => openClient(r.c), pay: r });
  for (const r of billRows()) { const x = r.split && r.split.next; if (!x) continue; const n = dayDiff(x.date); if (n <= 1) out.push({ w: 1, n: -n, name: r.c.name, sub: exact(x.left) + (n < 0 ? ' was due ' + partDay(x.date) : n ? ' is due tomorrow' : ' is due today') + ' · ' + exact(r.split.left) + ' left in all', open: () => openClient(r.c), part: r }); }
  for (const d of it.deals) { if (!['Lead', 'Pitched', 'Demo sent', 'Deciding'].includes(d.stage)) continue; const q = dealQuiet(d); if (q >= 0) out.push({ w: d.stage === 'Deciding' ? 2 : d.stage === 'Demo sent' ? 3 : 5, n: q, name: d.name, sub: d.stage + ' · last contact ' + (d.lastTouch ? ago(-dayDiff(d.lastTouch)) : 'not logged'), open: () => openDeal(d), row: d, c: 'deals' }); }
  for (const l of it.leads) if (webNew(l) && isDue(l)) out.push({ w: -1, n: Date.parse(l.webAt) / 1e6, name: l.name, web: true, sub: (l.webAsk ? 'Asked about ' + l.webAsk : 'Asked for a demo') + ' on your website ' + sinceShort(l.webAt), open: () => openLead(l), row: l, c: 'leads' });
  const inPlay = new Set(it.deals.map((d) => d.id));
  const rank = { interested: 2, callback: 3, sent: 4, info: 4 };
  for (const l of it.leads) if (isDue(l) && !webNew(l) && (FOLLOW.has(l.status || '') || l.remind) && !inPlay.has(l.id)) out.push({ w: rank[l.status] ?? 5, n: -(dueIn(l) ?? 0), name: l.name, sub: (l.status ? OUT[l.status][1] + ' ' + ago(daysSince(l.updatedAt) ?? 0) : 'Reminder set for today'), open: () => openLead(l), row: l, c: 'leads' });
  for (const r of it.renewals) { const n = r.renews ? dayDiff(r.renews) : 999; if (n <= 30) out.push({ w: 1, n: 30 - n, name: r.name, sub: n < 0 ? 'Renewal date passed' : 'Domain renews in ' + plural(n, 'day', 'days'), open: () => window.open('https://porkbun.com/account/domainsSpeedy', '_blank', 'noopener') }); }
  return out.sort((a, b) => a.w - b.w || (b.n || 0) - (a.n || 0));
}
// Replying isn't a cold call, so it doesn't count toward calls. It comes back in 2 days if nothing else is logged.
const logReply = (l) => save('leads', l.id, { ...clean(l), status: 'info', called: true, updatedAt: new Date().toISOString(), remind: '' }, 'Replied to ' + l.name);
function renderNeeds(it) {
  const el = $('needs'), list = needsList(it); el.replaceChildren();
  $('need-count').textContent = list.length ? list.length + ' waiting' : '';
  if (!list.length) el.append(h('p', 'empty', 'Nobody waiting on you. Good time to make calls.'));
  for (const x of list.slice(0, needAll ? 60 : 6)) {
    const row = h('div', 'need clickable'); row.onclick = (e) => { if (!e.target.closest('a,button')) x.open(); };
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', x.name), h('div', 'row-s', x.sub));
    const nt = x.row && lastNote(x.row); if (nt) m.append(h('div', 'need-note', (nt.when ? nt.when + ': ' : '') + nt.text));
    if (x.web) row.classList.add('web');
    const a = h('div', 'need-a');
    if (x.pay) { const b = h('button', 'btn sm', 'Mark paid'); b.type = 'button'; b.onclick = () => markPaid(x.pay); a.append(b); }
    if (x.part) { const b = h('button', 'btn sm', 'Log it'); b.type = 'button'; b.setAttribute('aria-label', 'Log a payment from ' + x.name); b.onclick = () => logPart(x.part.c, x.part.split); a.append(b); }
    if (x.row) {
      const tel = telOf(x.row.phone), msg = x.c === 'leads' ? textFor(x.row) : '';
      if (tel && msg) { const t = h('a', 'btn sm icon'); t.href = 'sms:' + tel + '&body=' + encodeURIComponent(msg); t.setAttribute('aria-label', 'Text ' + x.name); t.append(icon('msg')); a.append(t); }
      if (tel) { const c = h('a', 'btn sm icon call'); c.href = 'tel:' + tel; c.setAttribute('aria-label', 'Call ' + x.name); c.append(icon('phone')); a.append(c); }
      const z = h('button', 'btn sm icon'); z.type = 'button'; z.title = 'Remind me in 3 days'; z.setAttribute('aria-label', 'Remind me about ' + x.name + ' in 3 days'); z.append(icon('clock'));
      z.onclick = () => save(x.c, x.row.id, { ...clean(x.row), remind: plusDays(3) }, 'Reminder in 3 days'); a.append(z);
      if (x.web) { const k = h('button', 'btn sm icon'); k.type = 'button'; k.title = 'I replied'; k.setAttribute('aria-label', 'Mark ' + x.name + ' as replied'); k.append(icon('check')); k.onclick = () => logReply(x.row); a.append(k); }
      if (x.c === 'deals') { const k = h('button', 'btn sm icon'); k.type = 'button'; k.title = 'I followed up today'; k.setAttribute('aria-label', 'Followed up with ' + x.name + ' today'); k.append(icon('check')); k.onclick = () => save('deals', x.row.id, { ...clean(x.row), lastTouch: dayKey(Date.now()), remind: '' }, 'Followed up with ' + x.name); a.append(k); }
    }
    row.append(avatar(x.name), m, a); el.append(row);
  }
  const mb = $('need-more'); mb.hidden = list.length <= 6; mb.textContent = needAll ? 'Show less' : 'Show all ' + list.length;
}
$('need-more').onclick = () => { needAll = !needAll; renderNeeds(state.items); };
const markPaid = (r) => save('payments', uid('p'), { client: r.c.name, amount: r.due, kind: 'Monthly', date: dayKey(Date.now()), month: thisMonth() }, r.c.name + ' marked paid');

// ---------- home: calendar + tasks ----------
function calKind(t) { const s = t.toLowerCase(); if (s.startsWith('optional')) return 'opt'; if (/exam|presentation/.test(s)) return 'exam'; if (/school|bio|class/.test(s)) return 'school'; if (/work/.test(s)) return 'work'; if (/gym/.test(s)) return 'gym'; return ''; }
function renderCalendar(cal) {
  const el = $('calendar'); el.replaceChildren();
  if (!cal.configured) { el.append(h('p', 'empty', 'Add your Google Calendar link in Cloudflare to see your week here.')); return; }
  if (cal.error) { el.append(h('p', 'empty', 'Couldn’t load your calendar: ' + cal.error)); return; }
  if (!cal.events.length) { el.append(h('p', 'empty', 'Nothing scheduled in the next 7 days.')); return; }
  const todayK = dayKey(Date.now());
  let last = '';
  for (const e of cal.events.slice(0, 40)) {
    const k = e.allDay ? e.start : dayKey(e.start);
    if (k !== last) { last = k; el.append(h('div', 'cal-d' + (k === todayK ? ' today' : ''), k === todayK ? 'Today' : new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }))); }
    const kind = calKind(e.title);
    const isNow = !e.allDay && Date.parse(e.start) <= Date.now() && Date.parse(e.end || e.start) > Date.now();
    const row = h('div', 'cal-e' + (kind ? ' ' + kind : '') + (isNow ? ' now' : ''));
    row.append(h('span', 'cal-t', e.allDay ? 'All day' : fmtTime(e.start)));
    const n = h('span', 'cal-n');
    if (kind === 'opt') n.append(h('b', null, 'Optional'), document.createTextNode(e.title.replace(/^Optional\s*·\s*/, ''))); else n.textContent = e.title;
    row.append(n); el.append(row);
  }
}
function renderTasks(tasks) {
  const el = $('tasks'); el.replaceChildren();
  const rows = [...tasks].sort((a, b) => ((a.done === true) - (b.done === true)) || ((Number(a.order) || 0) - (Number(b.order) || 0)));
  const left = rows.filter((t) => t.done !== true).length;
  $('tasks-left').textContent = left ? left + ' left' : 'All done';
  if (!rows.length) { el.append(h('p', 'empty', 'Nothing on the list.')); return; }
  for (const t of rows) {
    const done = t.done === true;
    const row = h('div', 'task' + (done ? ' done' : ''));
    const c = h('button', 'check'); c.type = 'button'; c.append(icon('check'));
    c.setAttribute('aria-label', (done ? 'Mark not done: ' : 'Mark done: ') + t.title);
    c.onclick = () => { row.classList.toggle('done'); c.disabled = true; save('tasks', t.id, { ...clean(t), done: !done }, done ? 'Marked not done' : 'Done: ' + t.title); };
    const tt = h('span', 'task-t clickable', t.title); tt.onclick = () => openTask(t);
    row.append(c, tt);
    if (t.area) row.append(h('span', 'tag t-gray', t.area));
    if (done) { const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Remove ' + t.title); d.append(icon('x')); d.onclick = () => remove('tasks', t.id, 'Removed to-do'); row.append(d); }
    el.append(row);
  }
}

// ---------- pipeline ----------
function moveBtn(label, deal, to, opts = {}) {
  const b = h('button', 'btn sm' + (opts.primary ? ' pri' : '') + (opts.icon ? ' icon' : '')); b.type = 'button';
  if (opts.left) b.append(icon('left'));
  if (label) b.append(document.createTextNode(label));
  if (opts.right) b.append(icon('right'));
  b.setAttribute('aria-label', 'Move ' + deal.name + ' to ' + to);
  b.onclick = () => { b.disabled = true; moveDeal(deal, to); };
  return b;
}
let dragDeal = null;
async function moveDeal(deal, to) {
  await act(deal.name + ' → ' + to, async () => {
    const ok = await save('deals', deal.id, { ...clean(deal), stage: to, lastTouch: dayKey(Date.now()), remind: '' });
    if (ok && to === 'Won' && !state.items.clients.some((c) => c.id === deal.id || String(c.name).toLowerCase() === String(deal.name).toLowerCase())) {
      const founding = state.summary.foundingLeft > 0 && Number(deal.setup) === PLAN.FOUND_PRICE;
      await save('clients', deal.id, { name: deal.name, owner: '', area: deal.area || '', plan: deal.pkg || 'Website', monthly: Number(deal.monthly) || 0, setup: Number(deal.setup) || 0, founding, start: dayKey(Date.now()), site: '', status: 'Active' });
    }
  });
}
const priceOf = (name) => { const p = PACKAGES.find((x) => x[0] === name) || PACKAGES[0]; return { setup: p[1], monthly: p[2] }; };
function renderPackages() {
  const el = $('pk-rows'); el.replaceChildren();
  for (const [n, su, mo] of PACKAGES) { const tr = h('tr'); tr.append(h('td', null, n), h('td', 'n num', su ? money(su) : '—'), h('td', 'n num', money(mo)), h('td', 'n num', money(su + mo * 12))); el.append(tr); }
  $('pk-note').textContent = 'One Full Growth client brings in as much each month as ' + (349 / 99).toFixed(1) + ' Get Found clients.';
}
function renderPipeline(deals) {
  const st = $('stages'); st.replaceChildren();
  for (const s of STAGES) { const c = h('span', 'seg mini'); const d = h('span', 'dot'); d.style.background = STAGE_COLOR[s]; c.append(d, document.createTextNode(s), h('b', null, String(deals.filter((x) => x.stage === s).length))); st.append(c); }
  const el = $('board'); el.replaceChildren();
  STAGES.forEach((s, si) => {
    const col = h('div', 'col');
    col.addEventListener('dragover', (e) => { if (dragDeal && dragDeal.stage !== s) { e.preventDefault(); col.classList.add('drop'); } });
    col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
    col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('drop'); const d = dragDeal; dragDeal = null; if (d && d.stage !== s) moveDeal(d, s); });
    const list = deals.filter((d) => d.stage === s);
    const hd = h('div', 'col-h'); const lab = h('span'); const dot = h('span', 'dot'); dot.style.background = STAGE_COLOR[s]; lab.append(dot, document.createTextNode(s)); hd.append(lab, h('span', 'subtle', String(list.length))); col.append(hd);
    if (!list.length) col.append(h('div', 'empty', s === 'Won' ? 'Your next win lands here' : 'Nothing here'));
    for (const d of list) {
      const card = h('div', 'deal clickable'); card.draggable = true;
      card.addEventListener('dragstart', (e) => { dragDeal = d; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d.name); card.classList.add('drag'); });
      card.addEventListener('dragend', () => { dragDeal = null; card.classList.remove('drag'); });
      card.addEventListener('click', (e) => { if (!e.target.closest('a,button')) openDeal(d); });
      const tp = h('div', 'deal-top'); tp.append(avatar(d.name)); const nm = h('div'); nm.append(h('div', 'deal-n', d.name));
      const sv = Number(d.setup) || 0, mo = Number(d.monthly) || 0;
      nm.append(h('div', 'deal-m', [d.trade, mo || sv ? (sv ? money(sv) + ' + ' : '') + money(mo) + '/mo' : 'No price yet'].filter(Boolean).join(' · ')));
      tp.append(nm); card.append(tp);
      if (d.next) card.append(h('div', 'deal-x', d.next));
      const dn = lastNote(d); if (dn && dn.text !== d.next) card.append(h('div', 'deal-x note2', (dn.when ? dn.when + ': ' : '') + dn.text));
      const a = h('div', 'deal-a');
      if (si > 0) a.append(moveBtn('', d, STAGES[si - 1], { left: true, icon: true }));
      if (si === 3) a.append(moveBtn('Won', d, 'Won', { primary: true }));
      else if (si < STAGES.length - 1) a.append(moveBtn('Next', d, STAGES[si + 1], { right: true }));
      if (s !== 'Won') a.append(moveBtn('Lost', d, 'Lost'));
      card.append(a); col.append(card);
    }
    el.append(col);
  });
}
function renderClients(clients, payments) {
  const el = $('client-list'); el.replaceChildren();
  if (!clients.length) { el.append(h('div', 'card empty', 'No clients yet. Mark a deal Won and it shows up here.')); return; }
  const key = (s) => String(s || '').trim().toLowerCase();
  for (const c of clients) {
    const paid = clientPays(c).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const days = c.start ? daysSince(c.start + 'T12:00:00') : null;
    const card = h('div', 'card clickable');
    card.addEventListener('click', (e) => { if (!e.target.closest('a,button')) openClient(c); });
    const top = h('div', 'row'); top.style.padding = '0'; top.append(avatar(c.name));
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', c.name), h('div', 'row-s', [c.owner, c.area].filter(Boolean).join(' · ')));
    top.append(m);
    if (c.founding === true) top.append(h('span', 'pill t-y', 'Founding'));
    top.append(h('span', 'pill ' + ({ Active: 't-green', Paused: 't-y', Cancelled: 't-red' }[c.status || 'Active'] || 't-gray'), c.status || 'Active'));
    card.append(top);
    const kv = h('div', 'kv');
    for (const [l, v] of [['Monthly', money(c.monthly)], ['Paid so far', money(paid)], ['Client for', days == null ? '—' : days + (days === 1 ? ' day' : ' days')]]) { const d = h('div'); d.append(h('span', null, l), h('b', 'num', v)); kv.append(d); }
    card.append(kv);
    const sp = splitOf(c);
    if (sp && sp.next) card.append(h('div', 'split-line', exact(sp.left) + ' left on a split · next ' + exact(sp.next.left) + ' on ' + partDay(sp.next.date)));
    const f = h('div', 'foot-row'); f.append(h('span', null, c.plan || ''));
    const site = String(c.site || '');
    if (site.startsWith('https://') || site.startsWith('http://')) { const a = h('a', 'link'); a.href = site; a.target = '_blank'; a.rel = 'noopener'; a.append(document.createTextNode(site.replace(/^https?:\/\/(www\.)?/, '')), icon('arrow')); f.append(a); }
    card.append(f); el.append(card);
  }
}
function renderDomains(list) {
  const el = $('domains'); el.replaceChildren();
  if (!list.length) { el.append(h('p', 'empty', 'No domains tracked yet.')); return; }
  const rows = list.map((r) => ({ ...r, days: Math.round((Date.parse(r.renews + 'T12:00:00Z') - Date.now()) / 864e5) })).sort((a, b) => a.days - b.days);
  for (const r of rows) {
    const row = h('div', 'ren');
    const top = h('div', 'ren-top'); top.append(h('span', null, r.name), h('span', 'num', isNaN(r.days) ? '—' : r.days + ' days'));
    row.append(top, h('div', 'note', (r.what || '') + (r.renews ? ' · renews ' + new Date(r.renews + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '')));
    const bar = h('div', 'bar'); const i = h('i', r.days <= 30 ? 'y' : ''); bar.append(i); row.append(bar);
    el.append(row);
    requestAnimationFrame(() => { i.style.width = (isNaN(r.days) ? 0 : Math.max(2, Math.min(100, (365 - r.days) / 365 * 100))) + '%'; });
  }
}

// ---------- money ----------
const payKey = (p) => p.date || (p.month ? p.month + '-01' : '');
function payDate(p) {
  if (p.date) return new Date(p.date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return p.month ? monthLabel(p.month) + ' ’' + p.month.slice(2, 4) : '—';
}
/** Everything a client has paid: payments logged by hand, plus Stripe charges matched by the client's email (or business/owner name). */
function clientPays(c) {
  const key = (x) => String(x || '').trim().toLowerCase();
  const manual = state.items.payments.filter((p) => key(p.client) === key(c.name));
  const em = key(c.email), names = [key(c.name), key(c.owner)].filter(Boolean);
  const charges = ((state.stripe && state.stripe.charges) || []).filter((ch) => (em && key(ch.email) === em) || names.includes(key(ch.name)));
  const kindOf = (a) => (a === Number(c.monthly) ? 'Monthly' : a === Number(c.setup) ? 'Setup fee' : 'Payment');
  const stripe = charges.map((ch) => { const date = dayKey(ch.created); return { stripe: true, id: ch.id, client: c.name, amount: ch.amount, gross: ch.gross, kind: kindOf(ch.gross), date, month: date.slice(0, 7) }; });
  return manual.concat(stripe);
}
function renderLedger(payments) {
  const el = $('ledger'); el.replaceChildren();
  const rows = [...payments].sort((a, b) => payKey(b).localeCompare(payKey(a)));
  if (!rows.length) { const tr = h('tr'); const td = h('td', 'empty', 'No payments logged yet.'); td.colSpan = 5; tr.append(td); el.append(tr); return; }
  for (const p of rows) {
    const tr = h('tr', 'clickable');
    tr.addEventListener('click', (e) => { if (!e.target.closest('button')) openPayment(p); });
    const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Delete payment'); d.append(icon('x'));
    d.onclick = () => remove('payments', p.id, 'Payment deleted');
    const tdDel = h('td'); tdDel.append(d);
    tr.append(h('td', null, payDate(p)), h('td', null, p.client || ''), h('td', null, kindLabel(p.kind)), h('td', 'n num', money(p.amount)), tdDel);
    el.append(tr);
  }
}
function renderStripe(info, s) {
  const st = $('stripe-status');
  const ok = info.configured && !info.error;
  st.className = 'chip ' + (ok ? 't-green' : info.configured ? 't-red' : 't-gray');
  st.textContent = !info.configured ? 'Not set up' : info.error ? 'Error' : 'Live';
  if (info.error) banner('Stripe: ' + info.error);
  $('s-mrr').textContent = ok ? money(s.mrr) : '—';
  $('s-active').textContent = ok ? s.activeSubs : '—';
  $('s-payments').textContent = ok ? s.payments : '—';
  $('s-failed').textContent = ok ? s.failed30 : '—';
  $('s-pastdue').textContent = ok ? s.pastDue : '—';
}
const avgFee = () => { const s = state.summary, n = s.payingClients || 0; return n ? Math.round(s.mrr / n) : PLAN.MONTHLY; };
function project(m0, rate) { const out = []; let m = m0; for (let t = 0; t <= 48; t++) { out.push(m); m = m * (1 - PLAN.CHURN) + rate * avgFee(); } return out; }
function renderSim() {
  if (!state) return;
  const all = project(state.summary.mrr, simRate);
  const hit = all.findIndex((v) => v >= goalNow());
  $('sim-rate').textContent = simRate; $('sim-goal').textContent = money(goalNow());
  $('sim-note').textContent = 'Uses your average of ' + money(avgFee()) + ' a month per client, with 3% cancelling each month.';
  $('sim-months').textContent = hit < 0 ? 'over 4 years' : hit === 0 ? 'no time' : hit + (hit === 1 ? ' month' : ' months');
  const pts = all.slice(0, 13);
  const el = $('c-sim'); el.replaceChildren();
  const W = Math.max(260, el.clientWidth), H = 200, M = { t: 12, r: 6, b: 24, l: 46 };
  const maxY = Math.ceil(Math.max(goalNow() * 1.2, Math.max(...pts) * 1.1) / 500) * 500;
  const x = (i) => M.l + (W - M.l - M.r) * i / 12, y = (v) => H - M.b - (H - M.t - M.b) * v / maxY;
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  const defs = svgEl('defs', {}); const g = svgEl('linearGradient', { id: 'simg', x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(svgEl('stop', { offset: 0, 'stop-color': '#FFC933', 'stop-opacity': '.45' }), svgEl('stop', { offset: 1, 'stop-color': '#FFC933', 'stop-opacity': '0' })); defs.append(g); svg.append(defs);
  for (let v = 0; v <= maxY; v += maxY / 4) {
    svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: Math.round(y(v)) + 0.5, y2: Math.round(y(v)) + 0.5, stroke: 'rgb(var(--k)/.09)' }));
    const t = svgEl('text', { x: M.l - 8, y: y(v) + 4, 'text-anchor': 'end', fill: 'var(--muted)', 'font-size': 12 }); t.textContent = money(v); svg.append(t);
  }
  const now = new Date();
  const lab = (i) => new Date(now.getFullYear(), now.getMonth() + i, 15).toLocaleDateString('en-US', { month: 'short' });
  for (let i = 0; i <= 12; i += W < 420 ? 3 : 2) { const t = svgEl('text', { x: x(i), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === 12 ? 'end' : 'middle', fill: 'var(--muted)', 'font-size': 12 }); t.textContent = i === 0 ? 'Now' : lab(i); svg.append(t); }
  svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: y(goalNow()), y2: y(goalNow()), stroke: 'var(--green)', 'stroke-dasharray': '4 5', opacity: '.7' }));
  const gl = svgEl('text', { x: W - M.r, y: y(goalNow()) - 6, 'text-anchor': 'end', fill: 'var(--green)', 'font-size': 11, 'font-weight': 600 }); gl.textContent = 'Goal ' + money(goalNow()); svg.append(gl);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  svg.append(svgEl('path', { d: `${line}L${x(12)},${H - M.b}L${x(0)},${H - M.b}Z`, fill: 'url(#simg)' }));
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: '#FFC933', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  if (hit > 0 && hit <= 12) svg.append(svgEl('circle', { cx: x(hit), cy: y(all[hit]), r: 5, fill: 'var(--green)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  const dot = svgEl('circle', { r: 4.5, fill: '#FFC933', stroke: 'var(--bg)', 'stroke-width': 2, opacity: 0 }); svg.append(dot);
  const tip = h('div', 'tip-pop');
  const hitArea = svgEl('rect', { x: M.l, y: 0, width: Math.max(0, W - M.l - M.r), height: H, fill: 'transparent' });
  const show = (ev) => {
    const b = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(12, Math.round((ev.clientX - b.left - M.l) / (W - M.l - M.r) * 12)));
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i])); dot.setAttribute('opacity', 1);
    tip.textContent = (i === 0 ? 'Now' : lab(i)) + ': ' + money(pts[i]) + '/mo';
    tip.style.left = Math.max(60, Math.min(W - 60, x(i))) + 'px'; tip.style.top = y(pts[i]) + 'px'; tip.style.opacity = 1;
  };
  hitArea.addEventListener('pointermove', show); hitArea.addEventListener('pointerdown', show);
  hitArea.addEventListener('pointerleave', () => { dot.setAttribute('opacity', 0); tip.style.opacity = 0; });
  svg.append(hitArea);
  el.append(svg, tip);
}


// ---------- pop-up editor ----------
const SHEET = (() => {
  const bg = h('div', 'sheet-bg'); bg.hidden = true;
  const sh = h('div', 'sheet'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  bg.append(sh); document.body.append(bg);
  bg.addEventListener('click', (e) => { if (e.target === bg) closeSheet(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bg.hidden) closeSheet();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && lastGroup && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); }
  });
  return { bg, sh };
})();
function closeSheet() {
  SHEET.bg.classList.remove('open'); document.body.style.overflow = '';
  setTimeout(() => { if (!SHEET.bg.classList.contains('open')) { SHEET.bg.hidden = true; SHEET.sh.replaceChildren(); } }, 220);
}
function field(f, row) {
  const wrap = h('div', 'field' + (f.full ? ' full' : '') + (f.type === 'checkbox' ? ' check' : ''));
  const id = 'f-' + f.k;
  const lab = h('label', null, f.label); lab.htmlFor = id;
  let el;
  const v = f.get ? f.get(row) : row[f.k];
  if (f.type === 'select') { el = h('select', 'in'); for (const [val, text] of f.options) { const o = new Option(text, val); if (String(v ?? '') === val) o.selected = true; el.append(o); } if (v && !f.options.some((o) => o[0] === String(v))) el.append(new Option(v, v, true, true)); }
  else if (f.type === 'textarea') { el = h('textarea', 'in'); el.rows = 3; el.value = v || ''; }
  else if (f.type === 'checkbox') { el = h('input'); el.type = 'checkbox'; el.checked = v === true; }
  else { el = h('input', 'in'); el.type = f.type || 'text'; el.value = v ?? ''; if (f.type === 'number') { el.inputMode = 'decimal'; el.step = 'any'; } if (f.list) el.setAttribute('list', f.list); }
  el.id = id; el.name = f.k; if (f.placeholder) el.placeholder = f.placeholder;
  if (f.type === 'checkbox') wrap.append(el, lab); else wrap.append(lab, el);
  return wrap;
}
function openSheet({ title, sub, collection, row, id, fields = [], extra = [], deleteLabel, onSave, saveLabel, submit, detailsLabel }) {
  const sh = SHEET.sh; sh.replaceChildren();
  sh.append(h('div', 'sheet-grab'));
  const hd = h('div', 'sheet-h'); hd.append(avatar(title || '?'));
  const tt = h('div', 'row-m'); tt.append(h('div', 't', title || 'New'), h('div', 'row-s', sub || '')); hd.append(tt);
  const x = h('button', 'icon-btn'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.append(icon('x')); x.onclick = closeSheet; hd.append(x);
  sh.append(hd);
  if (extra.length) { const ex = h('div', 'sheet-sec'); ex.append(...extra); sh.append(ex); }
  if (!fields.length) { sh.append(h('div', 'sheet-pad')); SHEET.bg.hidden = false; document.body.style.overflow = 'hidden'; requestAnimationFrame(() => SHEET.bg.classList.add('open')); return; }
  const form = h('form', 'sheet-sec');
  form.append(h('div', 'sheet-lbl', detailsLabel || 'Details'));
  const grid = h('div', 'fields'); for (const f of fields) grid.append(field(f, row || {})); form.append(grid);
  const foot = h('div', 'sheet-f');
  if (row && deleteLabel) { const del = h('button', 'btn ghost danger'); del.type = 'button'; del.append(icon('x'), document.createTextNode(deleteLabel)); del.onclick = async () => { closeSheet(); await remove(collection, id, (title || 'Item') + ' removed'); }; foot.append(del); } else foot.append(h('span'));
  const sv = h('button', 'btn pri'); sv.type = 'submit'; sv.append(icon('check'), document.createTextNode(saveLabel || 'Save')); foot.append(sv);
  form.append(foot);
  for (const f of fields) if (f.onChange) form.elements[f.k].addEventListener('change', (e) => f.onChange(e.target.value, form));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const vals = {};
    for (const f of fields) {
      const el = form.elements[f.k];
      vals[f.k] = f.type === 'checkbox' ? el.checked : f.type === 'number' ? (el.value === '' ? 0 : Number(el.value)) : el.value.trim();
    }
    if (fields.some((f) => f.required && !vals[f.k])) { const bad = fields.find((f) => f.required && !vals[f.k]); form.elements[bad.k].focus(); return; }
    if (submit) { sv.disabled = true; const ok = await submit(vals, form); sv.disabled = false; if (ok) closeSheet(); return; }
    const data = { ...(row ? clean(row) : {}), ...vals };
    if (onSave) onSave(data, row || {});
    sv.disabled = true; closeSheet();
    await save(collection, id, data, (vals.name || vals.client || vals.title || title || 'Changes') + ' saved');
  });
  sh.append(form);
  SHEET.bg.hidden = false; document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => SHEET.bg.classList.add('open'));
}
function notesBox(c, row) {
  const box = h('div'); box.append(h('span', 'lbl', 'Notes history'));
  const list = h('div', 'log');
  const paint = () => { list.replaceChildren(); for (const n of [...(row.log || [])].reverse()) { const i = h('div', 'log-i'); i.append(h('time', null, new Date(n.at).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' })), h('span', null, n.text)); list.append(i); } };
  const f = h('form', 'log-f'); const inp = h('input', 'in'); inp.placeholder = 'What happened?'; inp.setAttribute('aria-label', 'New note'); inp.maxLength = 400; inp.autocomplete = 'off';
  const b = h('button', 'btn', 'Add'); b.type = 'submit'; f.append(inp, b);
  f.onsubmit = async (e) => {
    e.preventDefault(); const t = inp.value.trim(); if (!t) return; b.disabled = true;
    const before = row.log || [];
    row.log = [...before, { at: new Date().toISOString(), text: t }].slice(-40);
    if (c === 'deals') { row.lastTouch = dayKey(Date.now()); row.remind = ''; const lt = document.getElementById('f-lastTouch'); if (lt) lt.value = row.lastTouch; }
    if (await act('Note added', async () => { group.set(c + '\u0000' + row.id, { c, id: row.id, prev: { ...clean(row), log: before } }); return post({ collection: c, id: row.id, data: clean(row) }); })) inp.value = ''; else row.log = before;
    b.disabled = false; paint();
  };
  paint(); box.append(f); list.style.marginTop = '12px'; box.append(list); return box;
}
const opts = (arr) => arr.map((v) => Array.isArray(v) ? v : [v, v]);

function openLead(l) {
  const extra = [];
  extra.push(leadActions(l, true));
  if (tipBody(l)) extra.push(h('div', 'tip', tipBody(l)));
  const slot = h('div', 'say-slot');
  const paint = () => { slot.replaceChildren(); const el = scriptEl(l); if (el) slot.append(el); adsPick.hidden = targetOf(l) !== 'ads'; };
  const keep = (k, v) => { l[k] = v; const fe = document.getElementById('f-' + k); if (fe) fe.value = v; paint(); save('leads', l.id, clean(l), 'Saved'); };
  const tgtPick = pickRow('Calling for', TARGET, targetOf(l), (v) => keep('target', v));
  const adsPick = pickRow('Their Meta ads', ADS_PICK, l.ads || '', (v) => keep('ads', v));
  extra.push(tgtPick, adsPick, slot);
  paint();
  const ob = h('div'); ob.append(h('span', 'lbl', 'How did the call go?'));
  const outs = h('div', 'outs');
  for (const [k, label, ic, tint] of OUTCOMES) { const b = h('button', 'out' + ((l.status || '') === k ? ' on ' + tint : '')); b.type = 'button'; b.append(icon(ic), document.createTextNode(label)); b.onclick = () => { closeSheet(); logOutcome(l, k); }; outs.append(b); }
  ob.append(outs); extra.push(ob);
  if (!['no', 'won'].includes(l.status || '')) {
    const cb = h('div'); cb.append(h('span', 'lbl', 'Didn’t call them?'));
    const c = h('button', 'btn'); c.type = 'button'; c.append(icon('ban'), document.createTextNode('Not interested, don’t count a call'));
    c.onclick = () => { closeSheet(); clearLead(l); };
    cb.append(c); extra.push(cb);
  }
  const inPipe = state.items.deals.find((x) => x.id === l.id);
  const pb = h('button', 'btn'); pb.type = 'button'; pb.append(icon('board'), document.createTextNode(inPipe ? 'Open in pipeline' : 'Add to pipeline'));
  pb.onclick = () => {
    if (inPipe) { openDeal(inPipe); return; }
    closeSheet();
    const st = l.status || '';
    save('deals', l.id, { name: l.name, trade: l.trade || '', area: l.town || '', stage: st === 'sent' ? 'Demo sent' : st === 'interested' ? 'Deciding' : 'Pitched', pkg: targetOf(l) === 'ads' ? PACKAGES[1][0] : PACKAGES[0][0], ...priceOf(targetOf(l) === 'ads' ? PACKAGES[1][0] : PACKAGES[0][0]), lastTouch: dayKey(Date.now()), next: '', note: '' }, l.name + ' added to pipeline');
  };
  extra.push(pb, notesBox('leads', l));
  openSheet({
    title: l.name, sub: [l.trade, l.town].filter(Boolean).join(' · ') || 'Lead', collection: 'leads', row: l, id: l.id, deleteLabel: 'Remove lead', extra,
    fields: [
      { k: 'name', label: 'Business', full: true, required: true },
      { k: 'trade', label: 'Trade' }, { k: 'town', label: 'Town' },
      { k: 'owner', label: 'Owner' }, { k: 'first', label: 'First name' },
      { k: 'phone', label: 'Phone', type: 'tel' },
      { k: 'remind', label: 'Follow up on', type: 'date' },
      { k: 'status', label: 'Status', type: 'select', options: [['', 'New'], ...OUTCOMES.map((o) => [o[0], o[1]])] },
      { k: 'site', label: 'Website', type: 'select', options: Object.entries(SITE).map(([k, v]) => [k, k ? v[0] : 'Not checked']) },
      { k: 'target', label: 'Calling for', type: 'select', options: TARGET, get: (r) => targetOf(r) },
      { k: 'source', label: 'Found on', type: 'select', options: SOURCE, get: (r) => sourceOf(r) },
      { k: 'ads', label: 'Their Meta ads', type: 'select', options: [['', 'Not checked'], ...ADS_PICK] },
      { k: 'link', label: 'Link', type: 'url', placeholder: 'https://' },
      { k: 'adLink', label: 'Their ads (Ad Library link)', type: 'url', full: true, placeholder: 'Leave empty to search by their name' },
      { k: 'preview', label: 'Preview link (just for them)', type: 'url', full: true, placeholder: 'Leave empty to use your default' },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
      { k: 'tip', label: 'Research notes', type: 'textarea', full: true },
    ],
    onSave: (d, old) => { if (d.status !== (old.status || '')) { d.updatedAt = new Date().toISOString(); if (d.status && d.status !== 'no') d.called = true; if (d.remind === (old.remind || '')) d.remind = ''; } },
  });
}
const PKG_OPTS = [['', 'Custom'], ...PACKAGES.map((p) => [p[0], p[0]])];
const fillPrice = (v, form) => { const p = PACKAGES.find((x) => x[0] === v); if (p) { form.elements.setup.value = p[1]; form.elements.monthly.value = p[2]; } };
function openDeal(d) {
  const lead = state.items.leads.find((l) => l.id === d.id || String(l.name).toLowerCase() === String(d.name).toLowerCase());
  const extra = [];
  if (lead) { const b = h('button', 'btn'); b.type = 'button'; b.append(icon('phone'), document.createTextNode('Open in call list')); b.onclick = () => openLead(lead); extra.push(b); }
  extra.push(notesBox('deals', d));
  openSheet({
    title: d.name, sub: (d.stage || 'Deal') + (d.trade ? ' · ' + d.trade : ''), collection: 'deals', row: d, id: d.id, deleteLabel: 'Delete deal', extra,
    fields: [
      { k: 'name', label: 'Business', full: true, required: true },
      { k: 'trade', label: 'Trade' }, { k: 'area', label: 'Area' },
      { k: 'stage', label: 'Stage', type: 'select', options: opts([...STAGES, 'Lost']) },
      { k: 'lastTouch', label: 'Last contact', type: 'date' },
      { k: 'remind', label: 'Follow up on', type: 'date' },
      { k: 'pkg', label: 'Package', type: 'select', options: PKG_OPTS, onChange: fillPrice },
      { k: 'setup', label: 'Setup fee ($)', type: 'number' }, { k: 'monthly', label: 'Monthly ($)', type: 'number' },
      { k: 'next', label: 'Next step', full: true },
      { k: 'note', label: 'Notes', type: 'textarea', full: true },
    ],
  });
}
function openClient(c) {
  const key = (s) => String(s || '').trim().toLowerCase();
  const paid = clientPays(c).reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const kv = h('div', 'kv'); for (const [l, v] of [['Monthly', money(c.monthly)], ['Paid so far', money(paid)], ['Since', c.start || '—']]) {
    const d = h(l === 'Paid so far' ? 'button' : 'div', l === 'Paid so far' ? 'kv-edit' : null);
    if (l === 'Paid so far') { d.type = 'button'; d.setAttribute('aria-label', 'Edit payments'); d.onclick = () => openClientPayments(c); }
    d.append(h('span', null, l === 'Paid so far' ? 'Paid so far \u203a' : l), h('b', 'num', v)); kv.append(d);
  }
  const inv = h('button', 'btn pri'); inv.type = 'button'; inv.append(icon('receipt'), document.createTextNode('Send invoice')); inv.onclick = () => openInvoice(c);
  const extra = [kv, inv, splitBox(c)];
  if (c.lastInvoice) { const li = h('p', 'note'); li.append(document.createTextNode('Last invoice: ' + money(c.lastInvoice.amount) + ' \u00b7 ' + (c.lastInvoice.what || '') + ' \u00b7 ' + c.lastInvoice.date + ' ')); if (c.lastInvoice.url) { const a = h('a', 'link', 'View'); a.href = c.lastInvoice.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); } extra.push(li); }
  extra.push(notesBox('clients', c));
  openSheet({
    title: c.name, sub: (c.status || 'Active') + ' client', collection: 'clients', row: c, id: c.id, deleteLabel: 'Delete client', extra,
    fields: [
      { k: 'name', label: 'Business', full: true, required: true },
      { k: 'owner', label: 'Owner' }, { k: 'area', label: 'Area' },
      { k: 'email', label: 'Email (for invoices)', type: 'email' }, { k: 'phone', label: 'Phone', type: 'tel' },
      { k: 'plan', label: 'Plan', full: true },
      { k: 'monthly', label: 'Monthly ($)', type: 'number' }, { k: 'setup', label: 'Setup fee ($)', type: 'number' },
      { k: 'start', label: 'Client since', type: 'date' }, { k: 'billFrom', label: 'Monthly starts on', type: 'date' },
      { k: 'status', label: 'Status', type: 'select', options: opts(['Active', 'Paused', 'Cancelled']) },
      { k: 'site', label: 'Website', type: 'url', full: true, placeholder: 'https://' },
      { k: 'founding', label: 'Founding client', type: 'checkbox', full: true },
    ],
  });
}
/** Set up or change a split: the total, then up to five payments with dates. A blank amount takes whatever is left. */
function openSplit(c) {
  const sp = splitOf(c), row = { total: sp ? sp.total : Number(c.monthly) || '' };
  (sp ? sp.parts : [{ date: dayKey(Date.now()) }]).forEach((x, i) => { row['d' + i] = x.date; row['a' + i] = x.amount || ''; });
  const fields = [{ k: 'total', label: 'Total to split ($)', type: 'number', full: true, required: true }];
  for (let i = 0; i < 5; i++) fields.push({ k: 'd' + i, label: 'Payment ' + (i + 1) + ' due', type: 'date' }, { k: 'a' + i, label: 'Amount ($)', type: 'number', placeholder: 'The rest' });
  const err = h('p', 'note split-err'); err.setAttribute('role', 'alert'); err.hidden = true;
  const extra = [h('p', 'note', 'Leave one amount blank and it takes whatever is left.'), err];
  if (sp) { const off = h('button', 'btn'); off.type = 'button'; off.append(icon('x'), document.createTextNode('Remove this split')); off.onclick = async () => { closeSheet(); const d = clean(c); delete d.split; await save('clients', c.id, d, 'Split removed'); }; extra.push(off); }
  openSheet({
    title: c.name, sub: 'Split a payment', collection: 'clients', row, id: c.id, fields, extra, saveLabel: 'Save split', detailsLabel: 'Payments',
    submit: async (v) => {
      const bad = (t) => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); return false; };
      const cents = (n) => Math.round(n * 100) / 100, parts = [];
      for (let i = 0; i < 5; i++) { if (v['a' + i] && !v['d' + i]) return bad('Payment ' + (i + 1) + ' needs a date.'); if (v['d' + i]) parts.push({ date: v['d' + i], amount: cents(v['a' + i]) }); }
      if (parts.length < 2) return bad('Add at least two payments to split it.');
      if (parts.some((x) => x.amount < 0)) return bad('Amounts can’t be negative.');
      const blank = parts.filter((x) => !x.amount), sum = cents(parts.reduce((a, x) => a + x.amount, 0));
      if (blank.length > 1) return bad('Only one amount can be left blank.');
      if (blank.length) { if (sum >= v.total) return bad('The other payments already add up to ' + exact(sum) + '.'); blank[0].amount = cents(v.total - sum); }
      else if (sum !== cents(v.total)) return bad('Those add up to ' + exact(sum) + ', not ' + exact(v.total) + '.');
      parts.sort((a, b) => a.date.localeCompare(b.date));
      return save('clients', c.id, { ...clean(c), split: { total: cents(v.total), parts } }, 'Split saved');
    },
  });
}
/** The split section on a client: how much is in, what's left, and each payment with its date. */
function splitBox(c) {
  const box = h('div', 'split'), sp = splitOf(c);
  const edit = h('button', 'btn'); edit.type = 'button'; edit.append(icon('wallet'), document.createTextNode(sp ? 'Edit split' : 'Split a payment')); edit.onclick = () => openSplit(c);
  if (!sp) { box.append(edit); return box; }
  const top = h('div', 'split-t'); top.append(h('b', null, sp.left ? exact(sp.left) + ' left' : 'All paid'), h('span', null, exact(sp.paid) + ' of ' + exact(sp.total) + ' paid'));
  const bar = h('div', 'bar'), fill = h('i', 'g'); bar.append(fill); requestAnimationFrame(() => { fill.style.width = Math.min(100, sp.paid / sp.total * 100) + '%'; });
  const ul = h('ul', 'list');
  for (const x of sp.parts) {
    const late = x.left && dayDiff(x.date) < 0, li = h('li', 'row'), m = h('div', 'row-m');
    m.append(h('div', 'row-t', partDay(x.date)), h('div', 'row-s', !x.left ? 'Paid' : x.left < x.amount ? exact(x.left) + ' still owed' : late ? 'Late' : 'Not paid yet'));
    li.append(m, h('span', 'pill ' + (!x.left ? 't-green' : late ? 't-red' : 't-y'), exact(x.amount))); ul.append(li);
  }
  const acts = h('div', 'sheet-acts');
  if (sp.next) { const b = h('button', 'btn pri'); b.type = 'button'; b.append(icon('check'), document.createTextNode('Log payment')); b.onclick = () => logPart(c, sp); acts.append(b); }
  acts.append(edit); box.append(top, bar, ul, acts); return box;
}
function openClientPayments(c) {
  const key = (s) => String(s || '').trim().toLowerCase();
  const list = clientPays(c).sort((a, b) => payKey(b).localeCompare(payKey(a)));
  const total = list.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const ul = h('ul', 'list');
  if (!list.length) ul.append(h('li', 'row', 'No payments logged yet.'));
  for (const p of list) {
    const li = h('li', p.stripe ? 'row' : 'row clickable'); if (!p.stripe) li.onclick = () => openPayment(p);
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', kindLabel(p.kind) || 'Payment'), h('div', 'row-s', payDate(p) + (p.stripe ? ' \u00b7 paid through Stripe' : ' \u00b7 tap to edit')));
    li.append(m, h('b', 'num', money(p.amount))); ul.append(li);
  }
  const add = h('button', 'btn pri'); add.type = 'button'; add.append(icon('check'), document.createTextNode('Add payment'));
  add.onclick = () => openPayment({ client: c.name, kind: 'Monthly', date: dayKey(Date.now()) }, true);
  const back = h('button', 'btn'); back.type = 'button'; back.append(document.createTextNode('Back to ' + c.name)); back.onclick = () => openClient(c);
  openSheet({ title: c.name, sub: 'Paid so far: ' + money(total), extra: [ul, add, back] });
}
function payList() {
  let dl = $('pay-names'); if (!dl) { dl = h('datalist'); dl.id = 'pay-names'; document.body.append(dl); }
  dl.replaceChildren(); const names = new Set([...state.items.clients, ...state.items.deals].map((x) => x.name).filter(Boolean));
  for (const n of names) dl.append(new Option(n));
}
function openPayment(p, isNew) {
  payList();
  openSheet({
    title: p.client || 'Payment', sub: isNew ? 'New payment' : money(p.amount) + ' · ' + (kindLabel(p.kind) || 'Payment') + ' · ' + payDate(p), collection: 'payments', row: p, id: isNew ? uid('p') : p.id, deleteLabel: isNew ? null : 'Delete payment',
    fields: [
      { k: 'client', label: 'Business', full: true, required: true, list: 'pay-names' },
      { k: 'amount', label: 'Amount ($)', type: 'number', required: true },
      { k: 'kind', label: 'Type', type: 'select', options: opts(['Setup fee', 'Monthly', ['Partial', 'Partial payment'], 'Other']) },
      { k: 'date', label: 'Date', type: 'date', required: true, get: (r) => payKey(r) },
    ],
    onSave: (d) => { d.month = d.date.slice(0, 7); d.amount = Math.round(d.amount * 100) / 100; },
  });
}
function openTask(t) {
  openSheet({
    title: t.title, sub: 'To-do', collection: 'tasks', row: t, id: t.id, deleteLabel: 'Delete to-do',
    fields: [{ k: 'title', label: 'To-do', full: true, required: true }, { k: 'area', label: 'Tag' }, { k: 'done', label: 'Done', type: 'checkbox' }],
  });
}

// ---------- preview sender ----------
function previewLink(l) {
  const t = l.preview || settings().previewUrl || DEFAULT_PREVIEW;
  return t.replace(/\{name\}/g, encodeURIComponent(l.name || '')).replace(/\{slug\}/g, slug(l.name || ''));
}
function previewText(l) {
  return 'Hi' + (l.first ? ' ' + l.first : '') + ', it’s Ryder with PriceWink. Here’s the preview I put together for ' + (l.name || 'your business') + ': ' + previewLink(l) + ' Customers can get a price and book a time right from it. Want me to set it up with your real prices?';
}
function previewBtn(l) {
  const a = h('a', 'btn'); a.href = 'sms:' + telOf(l.phone) + '&body=' + encodeURIComponent(previewText(l));
  a.append(icon('send'), document.createTextNode('Preview'));
  a.title = 'Text them a preview and mark it sent';
  a.addEventListener('click', () => { save('leads', l.id, { ...clean(l), status: 'sent', called: true, updatedAt: new Date().toISOString(), remind: '' }, 'Preview sent to ' + l.name); });
  return a;
}
function setTheme(t) {
  try { localStorage.setItem('pw-theme', t); } catch { /* private mode */ }
  document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
}
function openSettings() {
  const row = state.items.settings.find((x) => x.id === 'main') || {};
  let cur = 'light'; try { cur = localStorage.getItem('pw-theme') || 'light'; } catch { /* private mode */ }
  openSheet({ title: 'Settings', sub: 'Goals, look and preview link', collection: 'settings', id: 'main', detailsLabel: 'Goals',
    row: { ...row, goal: goalNow(), callGoal: callGoal(), dmGoal: dmGoal(), previewUrl: row.previewUrl || DEFAULT_PREVIEW },
    extra: [pickRow('Look', [['light', 'Light glass'], ['dark', 'Dark glass'], ['auto', 'Match my device']], cur, setTheme)],
    fields: [
      { k: 'goal', label: 'Monthly money goal ($)', type: 'number', full: true, required: true },
      { k: 'callGoal', label: 'Calls a day', type: 'number' }, { k: 'dmGoal', label: 'DMs a day', type: 'number' },
      { k: 'previewUrl', label: 'Link used by the Preview button ({name} adds the business name)', type: 'url', full: true, required: true },
    ] });
}

// ---------- search and add ----------
function openFind() {
  if (!state) return;
  const wrap = h('div'); const inp = h('input', 'in pal-in'); inp.type = 'search'; inp.placeholder = 'Search, or type a new to-do'; inp.setAttribute('aria-label', 'Search or add'); inp.autocomplete = 'off';
  const list = h('div', 'pal'); list.style.marginTop = '10px'; wrap.append(inp, list);
  const go = (fn) => () => { closeSheet(); setTimeout(fn, 230); };
  const adds = [
    ['phone', 'Add a business to call', '', go(() => { setTab('calls'); $('lead-form').hidden = false; $('lead-form').elements.name.focus(); })],
    ['board', 'Add a deal', '', go(() => { setTab('pipeline'); document.querySelector('#view-pipeline details').open = true; $('deal-form').hidden = false; $('deal-form').elements.biz.focus(); })],
    ['wallet', 'Log a payment', 'Cash, Zelle or check', () => openPayment({ client: '', kind: 'Monthly', date: dayKey(Date.now()) }, true)],
    ['send', 'Log a DM', 'Counts toward today', () => { closeSheet(); logDm(); }],
    ['download', 'Export payments for taxes', '', () => { closeSheet(); exportCsv(); }],
  ];
  let sel = 0, items = [];
  const paint = () => {
    const q = inp.value.trim().toLowerCase(), it = state.items; items = [];
    const hit = (...f) => f.join(' ').toLowerCase().includes(q);
    if (!q) items = adds;
    else {
      const names = new Set();
      for (const c of it.clients) if (hit(c.name, c.owner, c.area)) { names.add(c.id); items.push(['users', c.name, 'Client', () => openClient(c)]); }
      for (const d of it.deals) if (!names.has(d.id) && hit(d.name, d.trade, d.area)) { names.add(d.id); items.push(['board', d.name, 'Deal · ' + d.stage, () => openDeal(d)]); }
      for (const l of it.leads) if (!names.has(l.id) && hit(l.name, l.trade, l.town, l.owner, l.phone)) items.push(['phone', l.name, [l.trade, l.town].filter(Boolean).join(' · ') || 'Lead', () => openLead(l)]);
      for (const t of it.tasks) if (hit(t.title)) items.push(['list', t.title, t.done ? 'Done' : 'To-do', () => openTask(t)]);
      items = items.slice(0, 8);
      for (const a of adds) if (hit(a[1])) items.push(a);
      const text = inp.value.trim().slice(0, 120);
      items.push(['plus', 'Add to-do: ' + text, '', () => { closeSheet(); save('tasks', uid('t'), { title: text, area: '', done: false, order: 100 + it.tasks.length }, 'Added to-do'); }]);
    }
    sel = Math.min(sel, items.length - 1); list.replaceChildren();
    items.forEach(([ic, t, sub, fn], i) => { const b = h('button', 'pal-i' + (i === sel ? ' sel' : '')); b.type = 'button'; const tile = h('span', 'ico'); tile.append(icon(ic)); const m = h('div', 'row-m'); m.append(h('div', 'row-t', t)); if (sub) m.append(h('div', 'row-s', sub)); b.append(tile, m); b.onclick = fn; list.append(b); });
  };
  inp.oninput = () => { sel = 0; paint(); };
  inp.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; paint(); } else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) items[sel][3](); } };
  paint(); openSheet({ title: 'Search or add', sub: 'Clients, deals, leads and to-dos', extra: [wrap] }); inp.focus();
}
const logDm = () => save('dms', uid('m'), { at: new Date().toISOString() }, 'DM logged');

// ---------- export ----------
function exportCsv() {
  const q = (v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t) && isNaN(Number(t))) t = "'" + t; return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const email = (x) => { const c = state.items.clients.find((k) => k.email && k.email.toLowerCase() === x); return c ? c.name : ''; };
  const rows = state.items.payments.map((p) => [payKey(p), p.client, p.kind, 'Outside Stripe', Number(p.amount) || 0, 0, Number(p.amount) || 0])
    .concat((state.stripe.charges || []).map((c) => [dayKey(c.created), email(c.email) || c.name, 'Card payment', 'Stripe', c.gross, c.fee, c.amount])).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const csv = [['Date', 'Client', 'Type', 'Paid through', 'Paid ($)', 'Stripe fee ($)', 'You kept ($)'], ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const a = h('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'PriceWink payments ' + dayKey(Date.now()) + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(plural(rows.length, 'payment', 'payments') + ' exported');
}

// ---------- what's working ----------
const titleCase = (s) => String(s).replace(/\b\w/g, (c) => c.toUpperCase());
const normTrade = (t) => titleCase(String(t || '').toLowerCase().split(/[\/,(&]| and /)[0].trim().replace(/\s*(services?|company|co)$/, '').trim());
const normTown = (t) => titleCase(String(t || '').toLowerCase().split(/[\/,(]/)[0].trim());
const DEMO = new Set(['interested', 'sent', 'won']);
function winRates(by) {
  const m = new Map();
  for (const l of state.items.leads) {
    if (!l.called && (!l.status || l.status === 'no')) continue;
    const k = by === 'trade' ? normTrade(l.trade) : normTown(l.town);
    if (!k) continue;
    const r = m.get(k) || { k, called: 0, demo: 0, won: 0 };
    r.called++; if (DEMO.has(l.status)) r.demo++; if (l.status === 'won') r.won++;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => (b.won / b.called - a.won / a.called) || (b.demo / b.called - a.demo / a.called) || b.called - a.called);
}
function openInsights(by = 'trade') {
  const wrap = h('div', 'ins');
  const tabs = h('div', 'chips');
  for (const [k, t] of [['trade', 'By trade'], ['town', 'By town']]) { const b = h('button', 'seg' + (k === by ? ' on' : ''), t); b.type = 'button'; b.onclick = () => openInsights(k); tabs.append(b); }
  wrap.append(tabs);
  const rows = winRates(by);
  const reached = state.items.leads.filter((l) => l.called || (l.status && l.status !== 'no'));
  const demo = reached.filter((l) => DEMO.has(l.status)).length, won = reached.filter((l) => l.status === 'won').length;
  const sum = h('div', 'ins-sum');
  for (const [v, t, c] of [[reached.length, 'called', ''], [demo, 'took a demo', 'b'], [won, 'signed', 'g']]) { const d = h('div', c); d.append(h('b', 'num', String(v)), h('span', null, t)); sum.append(d); }
  wrap.append(sum);
  const legend = h('div', 'ins-legend'); legend.append(h('span', 'lg b', 'Took a demo'), h('span', 'lg g', 'Signed'));
  wrap.append(legend);
  if (!rows.length) wrap.append(h('p', 'empty', 'Log a few calls and this fills in.'));
  const list = h('div', 'ins-list');
  for (const r of rows.slice(0, 10)) {
    const row = h('div', 'ins-row');
    const top = h('div', 'ins-top');
    const right = h('span', 'mono subtle');
    right.append(document.createTextNode(r.demo + ' demo · '), h('span', r.won ? 'ins-won' : '', r.won + ' signed'), document.createTextNode(' / ' + r.called));
    top.append(h('span', 'ins-k', r.k), right);
    const bar = h('div', 'bar dual');
    const d = h('i', 'b'); d.style.width = (r.demo / r.called * 100) + '%';
    const w = h('i', 'g'); w.style.width = (r.won / r.called * 100) + '%';
    bar.append(d, w); row.append(top, bar); list.append(row);
  }
  wrap.append(list);
  wrap.append(h('p', 'note', 'Sorted by signups first, then demos. “Took a demo” means they were interested or you sent them a preview. Trust a row more once it has 5+ calls.'));
  openSheet({ title: 'What’s working', sub: 'Demos vs. signups', extra: [wrap] });
}

// ---------- invoices ----------
function openInvoice(c) {
  const key = (s) => String(s || '').trim().toLowerCase();
  const paidSetup = clientPays(c).some((p) => p.kind === 'Setup fee');
  const what = paidSetup ? 'Monthly' : 'Setup fee';
  const amount = what === 'Monthly' ? Number(c.monthly) || PLAN.MONTHLY : Number(c.setup) || PLAN.SETUP;
  const note = h('p', 'note', 'Stripe emails the invoice to your client with a pay button. It shows up as paid here once they pay.');
  openSheet({
    title: c.name, sub: 'New invoice', row: { email: c.email || '', amount, what, description: '' }, extra: [note], detailsLabel: 'Invoice', saveLabel: 'Send invoice',
    fields: [
      { k: 'email', label: 'Client email', type: 'email', full: true, required: true },
      { k: 'what', label: 'For', type: 'select', options: opts(['Setup fee', 'Monthly', ['Partial', 'Partial payment'], 'Other']) },
      { k: 'amount', label: 'Amount ($)', type: 'number', required: true },
      { k: 'description', label: 'Note on invoice (optional)', full: true, placeholder: 'PriceWink website + quote tool' },
    ],
    submit: async (v) => {
      const desc = 'PriceWink · ' + v.what + (v.description ? ' · ' + v.description : '');
      const r = await fetch('/api/invoice', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: v.email, name: c.name, amount: v.amount, description: desc }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { banner(d.error || 'Couldn’t send the invoice.'); toast('Invoice not sent'); return false; }
      await save('clients', c.id, { ...clean(c), email: v.email, lastInvoice: { amount: v.amount, what: v.what, date: dayKey(Date.now()), url: d.url || '' } }, 'Invoice sent to ' + v.email);
      return true;
    },
  });
}

// ---------- payday forecast ----------
// ---------- split payments ----------
const exact = (v) => { const n = Math.round(Number(v) * 100) / 100; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const kindLabel = (k) => (k === 'Partial' ? 'Partial payment' : k || '');
const partDay = (k) => new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const sameClient = (p, c) => String(p.client || '').trim().toLowerCase() === String(c.name || '').trim().toLowerCase();
const logPart = (c, sp) => openPayment({ client: c.name, amount: sp.next.left, kind: 'Partial', date: dayKey(Date.now()) }, true);
/**
 * A client's split ({ total, parts: [{ date, amount }] }) with what's been paid worked in. Payments typed "Partial payment" fill it
 * in order, so paying a little more or less on one date just moves the next one. usedIn(month) is how much of that month's partials went here.
 */
function splitOf(c) {
  const s = c.split; if (!s || !(Number(s.total) > 0) || !Array.isArray(s.parts) || !s.parts.length) return null;
  const total = Number(s.total), from = s.parts[0].date.slice(0, 7), used = {};
  let paid = 0;
  for (const p of state.items.payments.filter((p) => p.kind === 'Partial' && sameClient(p, c) && payKey(p).slice(0, 7) >= from).sort((a, b) => payKey(a).localeCompare(payKey(b)))) {
    const take = Math.min(Number(p.amount) || 0, Math.round((total - paid) * 100) / 100); if (take <= 0) continue;
    paid = Math.round((paid + take) * 100) / 100; const k = payKey(p).slice(0, 7); used[k] = (used[k] || 0) + take;
  }
  let pool = paid;
  const parts = s.parts.map((x) => { const got = Math.min(pool, x.amount); pool = Math.round((pool - got) * 100) / 100; return { ...x, left: Math.round((x.amount - got) * 100) / 100 }; });
  return { total, paid, left: Math.round((total - paid) * 100) / 100, parts, next: parts.find((x) => x.left > 0) || null, usedIn: (mk) => used[mk] || 0 };
}

/** What each active client owes this month, and whether it's late. */
function billRows() {
  const mk = thisMonth(); const [y, m] = mk.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate(), today = Number(dayKey(Date.now()).slice(8, 10));
  const pm = (p) => p.month || String(p.date || '').slice(0, 7);
  return state.items.clients.filter((c) => (c.status || 'Active') === 'Active').map((c) => {
    const from = String(c.billFrom || ''), started = String(c.start || '');
    const pays = clientPays(c).filter((p) => pm(p) === mk);
    const paid = pays.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const newThisMonth = !from && started.slice(0, 7) === mk;
    const later = from && from.slice(0, 7) > mk;
    const day = Math.min(last, Number((from || started).slice(8, 10)) || 1);
    const fee = Number(c.monthly) || 0;
    const split = splitOf(c), toSplit = split ? split.usedIn(mk) : 0;
    const settled = pays.some((p) => p.kind === 'Monthly') || (fee > 0 && pays.reduce((a, p) => a + (Number(p.gross ?? p.amount) || 0), 0) - toSplit >= fee);
    // Partial payments that aren't part of a split come off this month's fee.
    const partial = Math.max(0, pays.filter((p) => p.kind === 'Partial').reduce((a, p) => a + (Number(p.amount) || 0), 0) - toSplit);
    const due = newThisMonth || later || settled ? 0 : fee - partial;
    const splitDue = split ? split.parts.filter((x) => x.date.slice(0, 7) <= mk).reduce((a, x) => a + x.left, 0) : 0;
    return { c, paid, due, split, splitDue, day, newThisMonth, later, late: due > 0 && day < today, lateBy: today - day };
  });
}
function renderForecast() {
  const mk = thisMonth(), now = new Date();
  const [y, m] = mk.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = Number(dayKey(Date.now()).slice(8, 10));
  const rows = billRows();
  const got = state.summary.thisMonth;
  const due = rows.reduce((a, r) => a + r.due + r.splitDue, 0);
  const total = got + due;
  $('fc-end').textContent = now.toLocaleDateString('en-US', { timeZone: TZ, month: 'short' }) + ' ' + last;
  $('fc-total').textContent = money(total);
  $('fc-got').textContent = money(got);
  $('fc-due').textContent = money(due);
  $('fc-left').textContent = last === today ? 'last day' : plural(last - today, 'day', 'days') + ' left';
  const scale = Math.max(total, goalNow());
  requestAnimationFrame(() => { $('fc-bar-got').style.width = (got / scale * 100) + '%'; $('fc-bar-due').style.width = (due / scale * 100) + '%'; });
  const el = $('fc-rows'); el.replaceChildren();
  if (!rows.length) el.append(h('li', 'empty', 'No active clients yet.'));
  for (const r of rows) {
    const li = h('li', 'row clickable'); li.onclick = () => openClient(r.c);
    li.append(avatar(r.c.name));
    const mm = h('div', 'row-m'); mm.append(h('div', 'row-t', r.c.name));
    const late = r.late;
    const sp = r.split && r.split.next ? r.split : null, spLate = sp && dayDiff(sp.next.date) < 0;
    if (sp && !r.due) {
      mm.append(h('div', 'row-s', exact(sp.paid) + ' of ' + exact(sp.total) + ' paid · ' + exact(sp.next.left) + ' due ' + partDay(sp.next.date) + (spLate ? ' · late' : '')));
      const b = h('button', 'btn sm', 'Log it'); b.type = 'button'; b.setAttribute('aria-label', 'Log a payment from ' + r.c.name); b.onclick = (e) => { e.stopPropagation(); logPart(r.c, sp); };
      li.append(mm, b, h('span', 'pill ' + (spLate ? 't-red' : 't-y'), exact(sp.left) + ' left')); el.append(li); continue;
    }
    mm.append(h('div', 'row-s', r.due ? 'Monthly due ' + monthLabel(mk) + ' ' + r.day + (late ? ' · late' : '') + (sp ? ' · ' + exact(sp.left) + ' left on a split' : '') : r.later ? 'Monthly starts ' + new Date(r.c.billFrom + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : r.newThisMonth ? 'New this month · monthly starts next month' : Number(r.c.monthly) ? 'Paid this month' : 'No monthly fee set'));
    li.append(mm);
    if (r.due) { const b = h('button', 'btn sm', 'Mark paid'); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); markPaid(r); }; li.append(b); }
    li.append(h('span', 'pill ' + (r.due ? (late ? 't-red' : 't-y') : 't-green'), r.due ? money(r.due) + ' due' : money(r.paid) + ' paid'));
    el.append(li);
  }
  const nm = new Date(Date.UTC(y, m, 15)).toISOString().slice(0, 7);
  const nextUp = rows.filter((r) => Number(r.c.monthly) && !(r.c.billFrom && String(r.c.billFrom).slice(0, 7) > nm));
  $('fc-next').textContent = 'Next month: ' + money(nextUp.reduce((a, r) => a + Number(r.c.monthly), 0)) + ' in monthly fees from ' + plural(nextUp.length, 'client', 'clients') + '.';
}

// ---------- wins ----------
function winsList() {
  const it = state.items, s = state.summary;
  const callsByDay = {}; for (const c of it.calls) { const k = dayKey(c.at); callsByDay[k] = (callsByDay[k] || 0) + 1; }
  const bestDay = Math.max(0, ...Object.values(callsByDay));
  const bestMonth = Math.max(0, ...s.months.map((m) => m.total));
  const previews = it.leads.filter((l) => ['sent', 'interested', 'won'].includes(l.status)).length;
  const nC = it.clients.length;
  return [
    { id: 'call1', t: 'First call logged', ic: 'phone', cur: it.calls.length, goal: 1 },
    { id: 'prev1', t: 'First preview sent', ic: 'send', cur: previews, goal: 1 },
    { id: 'client1', t: 'First client', ic: 'users', cur: nC, goal: 1 },
    { id: 'm100', t: 'First $100 month', ic: 'dollar', cur: bestMonth, goal: 100, money: true },
    { id: 'day20', t: '20 calls in one day', ic: 'flame', cur: bestDay, goal: 20 },
    { id: 'found', t: 'Founding spots filled', ic: 'star', cur: 3 - s.foundingLeft, goal: 3 },
    { id: 'm500', t: 'First $500 month', ic: 'dollar', cur: bestMonth, goal: 500, money: true },
    { id: 'calls100', t: '100 calls', ic: 'phone', cur: it.calls.length, goal: 100 },
    { id: 'client5', t: '5 clients', ic: 'users', cur: nC, goal: 5 },
    { id: 'm1k', t: 'First $1,000 month', ic: 'trophy', cur: bestMonth, goal: 1000, money: true },
    { id: 'mrr1k', t: '$1,000 a month recurring', ic: 'target', cur: s.mrr, goal: 1000, money: true },
    { id: 'm2500', t: 'First $2,500 month', ic: 'dollar', cur: bestMonth, goal: 2500, money: true },
    { id: 'client10', t: '10 clients', ic: 'trophy', cur: nC, goal: 10 },
    { id: 'mrr5k', t: '$5,000 a month recurring', ic: 'target', cur: s.mrr, goal: 5000, money: true },
    { id: 'mrr10k', t: '$10,000 a month recurring', ic: 'trophy', cur: s.mrr, goal: 10000, money: true },
  ].map((w) => ({ ...w, done: w.cur >= w.goal }));
}
function renderWins() {
  const list = winsList();
  const st = state.items.settings.find((x) => x.id === 'wins');
  const seen = (st && st.at) || {};
  const fresh = list.filter((w) => w.done && !seen[w.id]);
  if (fresh.length) {
    const at = { ...seen }; for (const w of fresh) at[w.id] = dayKey(Date.now());
    post({ collection: 'settings', id: 'wins', data: { at } });
    const local = state.items.settings.find((x) => x.id === 'wins'); if (local) local.at = at; else state.items.settings.push({ id: 'wins', at });
    if (st) { celebrate(); toast('New win: ' + fresh[fresh.length - 1].t); }
  }
  const done = list.filter((w) => w.done), next = list.find((w) => !w.done);
  $('wins-count').textContent = done.length + ' / ' + list.length;
  const row = $('wins-row'); row.replaceChildren();
  for (const w of list) { const b = h('span', 'badge-w' + (w.done ? ' on' : '')); b.title = w.t; b.append(icon(w.done ? w.ic : 'lock')); row.append(b); }
  const nx = $('wins-next'); nx.replaceChildren();
  if (next) {
    const top = h('div', 'goal-top'); top.append(h('span', null, 'Next: ' + next.t), h('b', 'num mono', (next.money ? money(next.cur) : Math.round(next.cur)) + ' / ' + (next.money ? money(next.goal) : next.goal)));
    const tr = h('div', 'track'); const i = h('i'); tr.append(i);
    nx.append(top, tr); requestAnimationFrame(() => { i.style.width = Math.min(100, next.cur / next.goal * 100) + '%'; });
  } else nx.append(h('p', 'note', 'Every win unlocked.'));
}
function openWins() {
  const list = winsList(), at = (state.items.settings.find((x) => x.id === 'wins') || {}).at || {};
  const wall = h('div', 'wall');
  for (const w of list) {
    const c = h('div', 'wall-i' + (w.done ? ' on' : ''));
    const ic = h('span', 'badge-w' + (w.done ? ' on' : '')); ic.append(icon(w.done ? w.ic : 'lock'));
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', w.t));
    m.append(h('div', 'row-s', w.done ? (at[w.id] ? 'Unlocked ' + new Date(at[w.id] + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Unlocked') : (w.money ? money(w.cur) + ' of ' + money(w.goal) : Math.round(w.cur) + ' of ' + w.goal)));
    c.append(ic, m); wall.append(c);
  }
  openSheet({ title: 'Wins', sub: list.filter((w) => w.done).length + ' of ' + list.length + ' unlocked', extra: [wall] });
}
function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('div', 'confetti');
  const cols = ['#FFC933', '#0E1B2E', '#FFE28A', '#8FA3C2'];
  for (let i = 0; i < 70; i++) { const p = h('i'); p.style.left = Math.random() * 100 + 'vw'; p.style.background = cols[i % cols.length]; p.style.animationDelay = Math.random() * 0.4 + 's'; p.style.setProperty('--x', (Math.random() * 200 - 100) + 'px'); p.style.setProperty('--r', (Math.random() * 720) + 'deg'); box.append(p); }
  document.body.append(box); setTimeout(() => box.remove(), 2600);
}

// ---------- forms and controls ----------
const thisMonth = () => dayKey(Date.now()).slice(0, 7);
function setMonth() { $('pay-form').elements.date.value = dayKey(Date.now()); }
function onSubmit(id, fn) {
  $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try { await fn(e.target); } finally { btn.disabled = false; }
  });
}
const slug = (s) => String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || uid('l');
onSubmit('task-form', async (f) => {
  const v = f.elements.todo.value.trim(); if (!v) return;
  if (await save('tasks', uid('t'), { title: v.slice(0, 120), area: '', done: false, order: 100 + state.items.tasks.length }, 'Added to-do')) f.reset();
});
onSubmit('lead-form', async (f) => {
  const v = f.elements.name.value.trim(); if (!v) return;
  let id = slug(v); if (state.items.leads.some((l) => l.id === id)) id = id.slice(0, 32) + '-' + Date.now().toString(36).slice(-5);
  const data = { name: v.slice(0, 90), trade: f.elements.trade.value.trim(), town: f.elements.town.value.trim(), phone: f.elements.phone.value.trim(), owner: f.elements.owner.value.trim(), first: f.elements.owner.value.trim().split(' ')[0] || '', site: f.elements.site.value, target: f.elements.target.value === 'ads' ? 'ads' : 'website', ads: f.elements.ads.value, source: f.elements.source.value, status: '', called: false, notes: '', tip: '', order: 400 };
  if (await save('leads', id, data, 'Added ' + v)) {
    const keepTarget = f.elements.target.value;
    f.reset(); f.elements.target.value = keepTarget; syncLeadForm();
    f.hidden = true;
    openLead(state.items.leads.find((l) => l.id === id) || { id, ...data });
  }
});
function syncLeadForm() {
  const f = $('lead-form'); const ads = f.elements.target.value === 'ads';
  f.elements.ads.hidden = !ads; f.elements.site.hidden = ads;
}
$('lead-form').elements.target.addEventListener('change', syncLeadForm);
onSubmit('deal-form', async (f) => {
  const v = f.elements.biz.value.trim(); if (!v) return;
  if (await save('deals', uid('d'), { name: v.slice(0, 80), trade: f.elements.trade.value.trim().slice(0, 60), area: '', stage: f.elements.stage.value, pkg: f.elements.pkg.value, ...priceOf(f.elements.pkg.value), lastTouch: dayKey(Date.now()), next: f.elements.step.value.trim().slice(0, 140), note: '' }, 'Added ' + v)) { f.reset(); f.hidden = true; document.querySelector('#view-pipeline details').open = false; }
});
onSubmit('pay-form', async (f) => {
  const amt = Number(f.elements.amount.value), date = f.elements.date.value, c = f.elements.client.value.trim();
  if (!c || !(amt > 0) || !date) return;
  if (await save('payments', uid('p'), { client: c.slice(0, 80), amount: Math.round(amt * 100) / 100, kind: f.elements.kind.value, date, month: date.slice(0, 7) }, 'Payment saved')) { f.reset(); setMonth(); f.closest('details').open = false; }
});
document.querySelector('#view-pipeline details').addEventListener('toggle', (e) => { $('deal-form').hidden = !e.target.open; });
$('insights-btn').addEventListener('click', () => openInsights());
$('settings').addEventListener('click', () => state && openSettings());
$('find').addEventListener('click', openFind);
$('find-k').textContent = /Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openFind(); } });
$('dm-add').addEventListener('click', logDm);
$('export').addEventListener('click', () => state && exportCsv());
$('deal-pkg').append(...PACKAGES.map((p) => new Option(p[0] + ', ' + (p[1] ? money(p[1]) + ' + ' : '') + money(p[2]) + '/mo', p[0])));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { try { if (localStorage.getItem('pw-theme') === 'auto') setTheme('auto'); } catch { /* private mode */ } });
if (matchMedia('(hover: hover)').matches) document.addEventListener('pointermove', (e) => { const c = e.target.closest && e.target.closest('.card'); if (!c) return; const b = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - b.left + 'px'); c.style.setProperty('--my', e.clientY - b.top + 'px'); }, { passive: true });
$('wins').addEventListener('click', openWins);
$('add-lead-btn').addEventListener('click', () => { const f = $('lead-form'); f.hidden = !f.hidden; if (!f.hidden) f.elements.name.focus(); });
$('lead-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; leadFilter = b.dataset.f; showCount = 30; document.querySelectorAll('#lead-filters .seg').forEach((x) => x.classList.toggle('on', x === b)); renderLeads(); });
$('source-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sourceFilter = b.dataset.s; showCount = 30; document.querySelectorAll('#source-filters .seg').forEach((x) => x.classList.toggle('on', x === b)); renderLeads(); });
$('site-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; siteFilter = b.dataset.w; showCount = 30; document.querySelectorAll('#site-filters .seg').forEach((x) => x.classList.toggle('on', x === b)); renderLeads(); });
$('q').addEventListener('input', (e) => { query = e.target.value; showCount = 30; renderLeads(); });
$('more').addEventListener('click', () => { showCount += 30; renderLeads(); });
$('rate').addEventListener('input', (e) => { simRate = Number(e.target.value) || 1; renderSim(); });
$('refresh').addEventListener('click', () => { $('refresh').classList.add('spin'); location.reload(); });
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/login'; });
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.filter) { leadFilter = b.dataset.filter; document.querySelectorAll('#lead-filters .seg').forEach((x) => x.classList.toggle('on', x.dataset.f === leadFilter)); if (state) renderLeads(); }
  setTab(b.dataset.goto);
}));
let lastW = window.innerWidth;
window.addEventListener('resize', () => { if (state && Math.abs(window.innerWidth - lastW) > 20) { lastW = window.innerWidth; drawMonths(state.summary.months); if (tab === 'money') renderSim(); } });
// Coming back to the dashboard: get the latest leads, and reload the page if a newer version is out (never while something is being typed or edited).
const appVersion = (html) => (html.match(/app\.js\?v=(\d+)/) || [])[1];
const MY_VERSION = appVersion(document.documentElement.outerHTML);
async function checkVersion() {
  try {
    const r = await fetch('/', { credentials: 'same-origin', cache: 'no-store' });
    const v = r.ok && appVersion(await r.text());
    const busy = (SHEET.bg && SHEET.bg.classList.contains('open')) || !$('lead-form').hidden || !$('deal-form').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (v && Number(v) > Number(MY_VERSION) && !busy) location.reload();
  } catch { /* offline, try again next time */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { load(); checkVersion(); } });
(() => {
  const c = $('pwcard'); if (!c || matchMedia('(hover: none)').matches) return;
  const w = c.parentElement;
  w.style.pointerEvents = 'auto';
  document.addEventListener('pointermove', (e) => { const r = w.getBoundingClientRect(); if (!r.width) return; const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight; c.style.transform = `rotateX(${14 - dy * 18}deg) rotateY(${-18 + dx * 26}deg) rotateZ(3deg)`; });
})();
setTab((location.hash || '#home').slice(1), false);
setMonth();
load();
