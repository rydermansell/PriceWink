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
  ['interested', 'Interested', 'flame', 't-y'],
  ['won', 'Signed up', 'trophy', 't-green'],
  ['no', 'Not interested', 'ban', 't-red'],
];
const OUT = Object.fromEntries(OUTCOMES.map((o) => [o[0], o]));
const REACHED = new Set(['callback', 'sent', 'interested', 'won', 'no']);
const FOLLOW = new Set(['sent', 'interested', 'callback']);
const RETRY = new Set(['noanswer', 'voicemail']);
const SITE = { none: ['No website', 't-red'], facebook: ['Facebook only', 't-orange'], weak: ['Weak site', 't-y'], site: ['Has website', 't-gray'], '': ['Website?', 't-gray'] };
const AV = ['t-y', 't-blue', 't-green', 't-purple', 't-orange', 't-teal', 't-pink', 't-red'];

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
const tintFor = (name) => { let x = 0; for (const c of String(name)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return AV[x % AV.length]; };
const avatar = (name) => h('span', 'avatar ' + tintFor(name), initials(name));
const daysSince = (iso) => { if (!iso) return null; const t = Date.parse(iso); return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 864e5)); };
const ago = (d) => d == null ? '' : d === 0 ? 'today' : d === 1 ? '1 day ago' : d + ' days ago';
const telOf = (p) => { let t = String(p || '').replace(/[^\d+]/g, ''); if (/^\d{10}$/.test(t)) t = '+1' + t; return t; };
const fitOf = (l) => { const m = String(l.tip || '').match(/^Fit (\d+)\/10/); return m ? +m[1] : null; };
const tipBody = (l) => String(l.tip || '').replace(/^Fit \d+\/10( so far)?( \([^)]*\))?\.\s*/, '');
const siteGroup = (s) => (s === 'none' || s === 'facebook') ? 'nosite' : s === 'weak' ? 'weak' : s === 'site' ? 'site' : '';

let state = null, simRate = 2, tab = 'home', leadFilter = 'todo', siteFilter = '', query = '', showCount = 30;
const openLeads = new Set();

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
function toast(t) { const el = $('toast'); el.replaceChildren(icon('check'), document.createTextNode(t)); el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); }
async function post(body) {
  const r = await fetch('/api/items', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { location.href = '/login'; return false; }
  if (!r.ok) { banner('That didn’t save. Try again.'); return false; }
  return true;
}
async function save(collection, id, data, reload = true) { const ok = await post({ collection, id, data }); if (ok && reload) await load(); return ok; }
async function remove(collection, id) { if (await post({ collection, id, delete: true })) await load(); }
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
  const overdue = it.leads.filter((l) => FOLLOW.has(l.status || '') && (daysSince(l.updatedAt) ?? 99) >= 3).length;

  // hero
  countUp($('m-total'), s.thisMonth);
  const ch = $('m-change'); ch.replaceChildren();
  ch.append(h('span', s.change >= 0 ? 'up' : 'dn', (s.change < 0 ? '−' : '+') + money(Math.abs(s.change))), document.createTextNode(' vs ' + s.lastLabel));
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
  $('k-active').textContent = s.activeClients;
  $('k-calls').textContent = cs.today;
  $('k-callgoal').textContent = PLAN.CALL_GOAL;
  drawRing($('k-ring'), cs.today / PLAN.CALL_GOAL);
  drawSpark(it.calls);
  const ov = $('k-overdue'); ov.textContent = overdue; ov.classList.toggle('bad', overdue > 0);
  countUp($('k-tax'), s.taxReserve);
  $('k-earned').textContent = money(s.earnedAll);
  $('k-founding').textContent = s.foundingLeft;
  renderPath(s, it);

  const nextEv = upcoming(state.calendar)[0];
  const bits = [];
  if (cs.followCount) bits.push(plural(cs.followCount, 'follow-up', 'follow-ups') + ' waiting');
  bits.push(cs.today ? plural(cs.today, 'call', 'calls') + ' today' : 'no calls yet today');
  if (nextEv) bits.push('next: ' + nextEv.e.title.replace(/^Optional\s*·\s*/, '') + (nextEv.now ? ' (now)' : ' at ' + fmtTime(nextEv.e.start)));
  const sub = bits.join(' · '); $('hello-sub').textContent = sub.charAt(0).toUpperCase() + sub.slice(1);

  renderNext(it.leads);
  renderHot(it.leads);
  renderCalendar(state.calendar);
  renderTasks(it.tasks);
  renderCalls(cs);
  renderPipeline(it.deals);
  renderClients(it.clients, it.payments);
  renderDomains(it.renewals);
  renderLedger(it.payments);
  renderStripe(state.stripe, s.stripe);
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
  const ov = leads.filter((l) => FOLLOW.has(l.status || '')).sort((a, b) => (daysSince(b.updatedAt) ?? 99) - (daysSince(a.updatedAt) ?? 99));
  if (ov.length && (daysSince(ov[0].updatedAt) ?? 99) >= 2) return { l: ov[0], why: 'Follow-up, ' + OUT[ov[0].status][1].toLowerCase() + ' ' + ago(daysSince(ov[0].updatedAt) ?? 0) };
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
  const sc = h('button', 'btn'); sc.type = 'button'; sc.append(icon('sparkle'), document.createTextNode('Script'));
  sc.onclick = () => { openLeads.add(l.id); query = l.name; $('q').value = l.name; renderLeads(); setTab('calls'); };
  acts.append(sc); el.append(acts);
}

function renderPath(s, it) {
  const total = Math.ceil(PLAN.GOAL / PLAN.MONTHLY);
  const have = Math.min(total, s.activeClients);
  const likely = Math.min(total - have, Math.round(s.pipelineMrr / PLAN.MONTHLY));
  const el = $('p-dots'); el.replaceChildren();
  for (let i = 0; i < total; i++) { const d = h('i', i < have ? 'on' : i < have + likely ? 'maybe' : ''); d.style.animation = `rise .5s ${i * 40}ms cubic-bezier(.2,.7,.2,1) both`; el.append(d); }
  $('p-have').textContent = have + ' / ' + total;
  const need = Math.max(0, total - have);
  const p = $('p-text'); p.replaceChildren();
  if (!need) p.append(document.createTextNode('You’ve hit $1,000 a month in recurring revenue.'));
  else p.append(h('b', null, plural(need, 'more client', 'more clients')), document.createTextNode(' at ' + money(PLAN.MONTHLY) + '/mo gets you there. Purple squares are deals your pipeline will likely close.'));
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
  const max = Math.max(PLAN.CALL_GOAL / 2, ...days.map((d) => by[d] || 0));
  days.forEach((d, i) => { const b = h('i', i === 13 ? 'today' : by[d] ? 'on' : ''); b.title = d + ': ' + (by[d] || 0); el.append(b); requestAnimationFrame(() => { b.style.height = Math.max(2, 22 * (by[d] || 0) / max) + 'px'; }); });
}

function drawRing(svg, frac) {
  svg.replaceChildren();
  const C = 2 * Math.PI * 14;
  svg.append(svgEl('circle', { cx: 18, cy: 18, r: 14, fill: 'none', stroke: 'rgba(255,255,255,.08)', 'stroke-width': 4 }));
  svg.append(svgEl('circle', { cx: 18, cy: 18, r: 14, fill: 'none', stroke: frac >= 1 ? '#4ADE80' : '#FFC933', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': `${Math.max(frac > 0 ? 2 : 0, C * Math.min(1, frac))} ${C}`, transform: 'rotate(-90 18 18)' }));
}

function drawMonths(months) {
  const el = $('c-months'); el.replaceChildren();
  const W = Math.max(240, el.clientWidth), H = 170, M = { t: 26, r: 14, b: 24, l: 14 };
  const max = Math.max(1, ...months.map((m) => m.total)) * 1.1;
  const x = (i) => M.l + (W - M.l - M.r) * i / (months.length - 1), y = (v) => H - M.b - (H - M.t - M.b) * v / max;
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  const defs = svgEl('defs', {});
  const lg = svgEl('linearGradient', { id: 'revl', x1: 0, y1: 0, x2: 1, y2: 0 });
  lg.append(svgEl('stop', { offset: 0, 'stop-color': '#60A5FA' }), svgEl('stop', { offset: .6, 'stop-color': '#A78BFA' }), svgEl('stop', { offset: 1, 'stop-color': '#FFC933' }));
  const ag = svgEl('linearGradient', { id: 'reva', x1: 0, y1: 0, x2: 0, y2: 1 });
  ag.append(svgEl('stop', { offset: 0, 'stop-color': '#FFC933', 'stop-opacity': '.22' }), svgEl('stop', { offset: 1, 'stop-color': '#FFC933', 'stop-opacity': '0' }));
  const gl = svgEl('filter', { id: 'glow', x: '-20%', y: '-50%', width: '140%', height: '200%' });
  gl.append(svgEl('feGaussianBlur', { stdDeviation: 4 }));
  defs.append(lg, ag, gl); svg.append(defs);
  for (let i = 0; i < months.length; i++) svg.append(svgEl('line', { x1: x(i), x2: x(i), y1: M.t - 6, y2: H - M.b, stroke: 'rgba(255,255,255,.04)' }));
  const pts = months.map((m, i) => [x(i), y(m.total)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  svg.append(svgEl('path', { d: `${d} L${pts.at(-1)[0]},${H - M.b} L${pts[0][0]},${H - M.b}Z`, fill: 'url(#reva)' }));
  const glow = svgEl('path', { d, fill: 'none', stroke: 'url(#revl)', 'stroke-width': 6, opacity: .45, filter: 'url(#glow)' });
  const line = svgEl('path', { d, fill: 'none', stroke: 'url(#revl)', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  svg.append(glow, line);
  months.forEach((m, i) => {
    const last = i === months.length - 1;
    if (m.total || last) svg.append(svgEl('circle', { cx: pts[i][0], cy: pts[i][1], r: last ? 4.5 : 3, fill: last ? '#FFC933' : '#161619', stroke: last ? 'rgba(255,201,51,.35)' : '#A78BFA', 'stroke-width': last ? 6 : 1.5 }));
    if (m.total) { const t = svgEl('text', { x: pts[i][0], y: pts[i][1] - 12, 'text-anchor': last ? 'end' : 'middle', fill: last ? '#EDEDEF' : '#A1A1AA', 'font-size': 11.5, 'font-family': 'ui-monospace,SF Mono,Menlo,monospace' }); t.textContent = money(m.total); svg.append(t); }
    const l = svgEl('text', { x: pts[i][0], y: H - 4, 'text-anchor': i === 0 ? 'start' : last ? 'end' : 'middle', fill: last ? '#EDEDEF' : '#71717A', 'font-size': 11 }); l.textContent = monthLabel(m.month); svg.append(l);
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
  const counts = { todo: 0, follow: 0, retry: 0, done: 0, all: leads.length };
  for (const l of leads) counts[bucket(l)]++;
  return { today: t.length, week: w.length, reachPct: w.length ? Math.round((reached / w.length) * 100) : null, hot: leads.filter((l) => l.status === 'interested' || l.status === 'won').length, counts, followCount: counts.follow };
}
function bucket(l) { const st = l.status || ''; if (FOLLOW.has(st)) return 'follow'; if (RETRY.has(st)) return 'retry'; if (st === 'won' || st === 'no') return 'done'; return l.called ? 'retry' : 'todo'; }

function scriptFor(l) {
  const st = l.status || '';
  const hi = 'Hi' + (l.first ? ', is this ' + l.first + '?' : ',') + ' this is Ryder, I’m local here in Knoxville. ';
  const n = l.name || 'your business';
  if (st === 'no' || st === 'won') return null;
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
function textFor(l) {
  const st = l.status || '';
  if (st === 'no' || st === 'won' || !(l.called || st)) return '';
  const hi = 'Hi' + (l.first ? ' ' + l.first : '') + ', ';
  const n = l.name || 'your business';
  if (st === 'sent' || st === 'interested') return hi + 'it’s Ryder. Just following up on the preview site I built for ' + n + '. Did you get a chance to look? I can have it live with your real prices in a few days.';
  if (st === 'callback') return hi + 'it’s Ryder following up about the website for ' + n + '. Is now a good time for a quick call, or is there a better time today?';
  return hi + 'this is Ryder, I’m local here in Knoxville. I tried calling earlier. I put together a free preview of a website for ' + n + ' where customers can get a price and book a time. OK if I text it over?';
}
function mapsUrl(l) { if (/facebook\.com/.test(l.link || '')) return l.link; return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([l.name, String(l.town || '').split('/')[0].trim(), 'TN'].filter(Boolean).join(' ')); }

async function logOutcome(l, outcome) {
  const at = new Date().toISOString();
  const okLead = await save('leads', l.id, { ...clean(l), status: outcome, called: true, updatedAt: at }, false);
  if (!okLead) return;
  await save('calls', uid('c'), { lead: l.id, name: l.name, outcome, at }, false);
  toast(l.name + ': ' + OUT[outcome][1]);
  await load();
}

function renderCalls(cs) {
  $('c-today').textContent = cs.today;
  $('c-week').textContent = cs.week;
  $('c-reach').textContent = cs.reachPct == null ? '—' : cs.reachPct + '%';
  $('c-hot').textContent = cs.hot;
  for (const k of ['todo', 'follow', 'retry', 'done', 'all']) $('f-' + k).textContent = cs.counts[k];
  const b = $('calls-badge'); b.hidden = !cs.followCount; b.textContent = cs.followCount;
  renderLeads();
}

function renderLeads() {
  const el = $('leads'); el.replaceChildren();
  const q = query.trim().toLowerCase();
  let list = state.items.leads.filter((l) => q ? [l.name, l.trade, l.town, l.owner].join(' ').toLowerCase().includes(q) : (leadFilter === 'all' || bucket(l) === leadFilter));
  if (siteFilter) list = list.filter((l) => siteGroup(l.site) === siteFilter);
  const rank = { interested: 0, callback: 1, sent: 2, voicemail: 3, noanswer: 4, won: 5, no: 6 };
  list.sort((a, b) => {
    if (leadFilter === 'todo' && !q) return ((fitOf(b) ?? -1) - (fitOf(a) ?? -1)) || ((a.order || 0) - (b.order || 0));
    if (leadFilter === 'follow' || leadFilter === 'retry') return ((rank[a.status] ?? 9) - (rank[b.status] ?? 9)) || ((daysSince(b.updatedAt) ?? 0) - (daysSince(a.updatedAt) ?? 0));
    return ((fitOf(b) ?? -1) - (fitOf(a) ?? -1)) || String(a.name).localeCompare(String(b.name));
  });
  if (!list.length) { el.append(h('div', 'card empty', q ? 'No business matches “' + query.trim() + '”.' : 'Nothing here right now.')); $('more').hidden = true; return; }
  for (const l of list.slice(0, showCount)) el.append(leadCard(l));
  $('more').hidden = list.length <= showCount;
  $('more').textContent = 'Show ' + Math.min(30, list.length - showCount) + ' more';
}

function leadCard(l) {
  const card = h('article', 'card lead' + (openLeads.has(l.id) ? ' open' : ''));
  const top = h('div', 'lead-top');
  const fit = fitOf(l);
  if (fit != null) { const f = h('div', 'fit ' + (fit >= 7 ? 'hi' : fit >= 5 ? 'mid' : 'lo')); f.append(h('b', null, String(fit)), h('span', null, 'FIT')); top.append(f); } else top.append(avatar(l.name));
  const m = h('div', 'lead-m');
  m.append(h('div', 'lead-n', l.name), h('div', 'lead-s', [l.trade, l.town].filter(Boolean).join(' · ')));
  top.append(m);
  const st = l.status || '';
  if (st) { const o = OUT[st]; const p = h('span', 'pill ' + (o ? o[3] : 't-gray'), o ? o[1] : st); top.append(p); }
  else top.append(h('span', 'pill t-gray', 'New'));
  top.addEventListener('click', () => { openLeads.has(l.id) ? openLeads.delete(l.id) : openLeads.add(l.id); card.replaceWith(leadCard(l)); });
  card.append(top);

  const chips = h('div', 'lead-chips');
  const sv = SITE[l.site || ''] || SITE[''];
  const sc = h('span', 'chip ' + sv[1]); sc.append(icon('globe'), document.createTextNode(sv[0])); chips.append(sc);
  if (l.first || l.owner) { const oc = h('span', 'chip t-gray'); oc.append(icon('users'), document.createTextNode(l.first || String(l.owner).split(/[ ,(]/)[0])); chips.append(oc); }
  if (l.phone) { const pc = h('span', 'chip t-gray num', l.phone); chips.append(pc); }
  const d = daysSince(l.updatedAt);
  if (l.called && d != null) { const ac = h('span', 'chip ' + (FOLLOW.has(st) && d >= 3 ? 't-red' : 't-gray')); ac.append(icon('clock'), document.createTextNode(ago(d))); chips.append(ac); }
  card.append(chips);

  const acts = h('div', 'lead-acts');
  const tel = telOf(l.phone);
  if (tel) { const a = h('a', 'btn call'); a.href = 'tel:' + tel; a.append(icon('phone'), document.createTextNode('Call')); acts.append(a); }
  const msg = textFor(l);
  if (tel && msg) { const a = h('a', 'btn text'); a.href = 'sms:' + tel + '&body=' + encodeURIComponent(msg); a.append(icon('msg'), document.createTextNode('Text')); acts.append(a); }
  const mp = h('a', 'btn icon'); mp.href = mapsUrl(l); mp.target = '_blank'; mp.rel = 'noopener'; mp.setAttribute('aria-label', 'Open ' + l.name + ' on the map'); mp.append(icon('pin')); acts.append(mp);
  const tg = h('button', 'btn icon'); tg.type = 'button'; tg.setAttribute('aria-label', openLeads.has(l.id) ? 'Show less' : 'Show more'); tg.append(icon(openLeads.has(l.id) ? 'x' : 'down'));
  tg.onclick = () => { openLeads.has(l.id) ? openLeads.delete(l.id) : openLeads.add(l.id); card.replaceWith(leadCard(l)); };
  acts.append(tg);
  card.append(acts);

  if (openLeads.has(l.id)) {
    const more = h('div', 'lead-more');
    if (tipBody(l)) more.append(h('div', 'tip', tipBody(l)));
    const sc2 = scriptFor(l);
    if (sc2) { const say = h('div', 'say'); const hd = h('div', 'say-h'); hd.append(icon('sparkle'), document.createTextNode(sc2.head)); say.append(hd, h('p', null, sc2.text)); if (sc2.offer) say.append(h('p', 'offer', 'Offer: ' + sc2.offer)); more.append(say); }
    const ob = h('div'); ob.append(h('span', 'lbl', 'How did the call go?'));
    const outs = h('div', 'outs');
    for (const [k, label, ic, tint] of OUTCOMES) { const b = h('button', 'out' + (st === k ? ' on ' + tint : '')); b.type = 'button'; b.append(icon(ic), document.createTextNode(label)); b.onclick = () => { b.disabled = true; logOutcome(l, k); }; outs.append(b); }
    ob.append(outs); more.append(ob);
    const nb = h('div'); nb.append(h('span', 'lbl', 'Notes'));
    const ta = h('textarea', 'in'); ta.value = l.notes || ''; ta.placeholder = 'Who you talked to, when to call back…'; ta.style.width = '100%';
    ta.onblur = () => { if ((l.notes || '') !== ta.value) save('leads', l.id, { ...clean(l), notes: ta.value.slice(0, 2000), updatedAt: new Date().toISOString() }).then(() => toast('Notes saved')); };
    nb.append(ta); more.append(nb);
    const row = h('div', 'form'); row.style.marginTop = '0';
    const sel = h('select', 'in'); sel.setAttribute('aria-label', 'Website');
    for (const [k, v] of Object.entries(SITE)) { const o = new Option(k ? v[0] : 'Website not checked', k); if ((l.site || '') === k) o.selected = true; sel.append(o); }
    sel.onchange = () => save('leads', l.id, { ...clean(l), site: sel.value });
    const toDeal = h('button', 'btn'); toDeal.type = 'button'; toDeal.append(icon('board'), document.createTextNode(state.items.deals.some((x) => x.id === l.id) ? 'In pipeline' : 'Add to pipeline'));
    toDeal.disabled = state.items.deals.some((x) => x.id === l.id);
    toDeal.onclick = async () => { toDeal.disabled = true; await save('deals', l.id, { name: l.name, trade: l.trade || '', area: l.town || '', stage: st === 'sent' ? 'Demo sent' : st === 'interested' ? 'Deciding' : 'Pitched', setup: PLAN.SETUP, monthly: PLAN.MONTHLY, lastTouch: dayKey(Date.now()), next: '', note: '' }); toast('Added to pipeline'); };
    const del = h('button', 'btn ghost'); del.type = 'button'; del.append(icon('x'), document.createTextNode('Remove'));
    del.onclick = () => { if (del.dataset.armed) remove('leads', l.id); else { del.dataset.armed = '1'; del.lastChild.textContent = 'Tap again to remove'; setTimeout(() => { delete del.dataset.armed; del.lastChild.textContent = 'Remove'; }, 2500); } };
    row.append(sel, toDeal, del);
    more.append(row);
    card.append(more);
  }
  return card;
}

function renderHot(leads) {
  const el = $('hot'); el.replaceChildren();
  const list = leads.filter((l) => FOLLOW.has(l.status || '')).map((l) => ({ l, d: daysSince(l.updatedAt) ?? 99 }))
    .sort((a, b) => ({ interested: 0, callback: 1, sent: 2 }[a.l.status] - { interested: 0, callback: 1, sent: 2 }[b.l.status]) || b.d - a.d).slice(0, 6);
  if (!list.length) { el.append(h('li', 'empty', 'Nobody waiting on you. Nice.')); return; }
  for (const { l, d } of list) {
    const li = h('li', 'row');
    li.append(avatar(l.name));
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', l.name));
    const sub = h('div', 'row-s'); sub.textContent = OUT[l.status][1] + ' · ' + (d >= 99 ? 'no date' : ago(d)); m.append(sub);
    li.append(m);
    const tel = telOf(l.phone);
    if (tel) { const a = h('a', 'btn sm icon call'); a.href = 'tel:' + tel; a.setAttribute('aria-label', 'Call ' + l.name); a.append(icon('phone')); li.append(a); const msg = textFor(l); if (msg) { const t = h('a', 'btn sm icon text'); t.href = 'sms:' + tel + '&body=' + encodeURIComponent(msg); t.setAttribute('aria-label', 'Text ' + l.name); t.append(icon('msg')); li.append(t); } }
    el.append(li);
  }
}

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
    c.onclick = () => { row.classList.toggle('done'); c.disabled = true; save('tasks', t.id, { ...clean(t), done: !done }); };
    row.append(c, h('span', 'task-t', t.title));
    if (t.area) row.append(h('span', 'tag ' + tintFor(t.area), t.area));
    if (done) { const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Remove ' + t.title); d.append(icon('x')); d.onclick = () => remove('tasks', t.id); row.append(d); }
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
  b.onclick = async () => {
    b.disabled = true;
    const ok = await save('deals', deal.id, { ...clean(deal), stage: to, lastTouch: dayKey(Date.now()) }, false);
    if (ok && to === 'Won' && !state.items.clients.some((c) => c.id === deal.id || String(c.name).toLowerCase() === String(deal.name).toLowerCase())) {
      const founding = state.summary.foundingLeft > 0;
      await save('clients', deal.id, { name: deal.name, owner: '', area: deal.area || '', plan: 'Website + quote tool', monthly: Number(deal.monthly) || PLAN.MONTHLY, setup: founding ? PLAN.FOUND_PRICE : (Number(deal.setup) || PLAN.SETUP), founding, start: dayKey(Date.now()), site: '', status: 'Active' }, false);
      toast(deal.name + ' is now a client');
    }
    await load();
  };
  return b;
}
function renderPipeline(deals) {
  const st = $('stages'); st.replaceChildren();
  for (const s of STAGES) { const c = h('span', 'seg mini'); const d = h('span', 'dot'); d.style.background = STAGE_COLOR[s]; c.append(d, document.createTextNode(s), h('b', null, String(deals.filter((x) => x.stage === s).length))); st.append(c); }
  const el = $('board'); el.replaceChildren();
  STAGES.forEach((s, si) => {
    const col = h('div', 'col');
    const list = deals.filter((d) => d.stage === s);
    const hd = h('div', 'col-h'); const lab = h('span'); const dot = h('span', 'dot'); dot.style.background = STAGE_COLOR[s]; lab.append(dot, document.createTextNode(s)); hd.append(lab, h('span', 'subtle', String(list.length))); col.append(hd);
    if (!list.length) col.append(h('div', 'empty', s === 'Won' ? 'Your next win lands here' : 'Nothing here'));
    for (const d of list) {
      const card = h('div', 'deal');
      const tp = h('div', 'deal-top'); tp.append(avatar(d.name)); const nm = h('div'); nm.append(h('div', 'deal-n', d.name));
      const sv = Number(d.setup) || 0, mo = Number(d.monthly) || 0;
      nm.append(h('div', 'deal-m', [d.trade, mo || sv ? money(sv) + ' + ' + money(mo) + '/mo' : 'Referral partner'].filter(Boolean).join(' · ')));
      tp.append(nm); card.append(tp);
      if (d.next) card.append(h('div', 'deal-x', d.next));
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
    const paid = payments.filter((p) => key(p.client) === key(c.name)).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const days = c.start ? daysSince(c.start + 'T12:00:00') : null;
    const card = h('div', 'card');
    const top = h('div', 'row'); top.style.padding = '0'; top.append(avatar(c.name));
    const m = h('div', 'row-m'); m.append(h('div', 'row-t', c.name), h('div', 'row-s', [c.owner, c.area].filter(Boolean).join(' · ')));
    top.append(m);
    if (c.founding === true) top.append(h('span', 'pill t-y', 'Founding'));
    top.append(h('span', 'pill t-green', c.status || 'Active'));
    card.append(top);
    const kv = h('div', 'kv');
    for (const [l, v] of [['Monthly', money(c.monthly)], ['Paid so far', money(paid)], ['Client for', days == null ? '—' : days + (days === 1 ? ' day' : ' days')]]) { const d = h('div'); d.append(h('span', null, l), h('b', 'num', v)); kv.append(d); }
    card.append(kv);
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
function renderLedger(payments) {
  const el = $('ledger'); el.replaceChildren();
  const rows = [...payments].sort((a, b) => String(b.month).localeCompare(String(a.month)));
  if (!rows.length) { const tr = h('tr'); const td = h('td', 'empty', 'No payments logged yet.'); td.colSpan = 5; tr.append(td); el.append(tr); return; }
  for (const p of rows) {
    const tr = h('tr');
    const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Delete payment'); d.append(icon('x'));
    d.onclick = () => { if (d.dataset.armed) remove('payments', p.id); else { d.dataset.armed = '1'; d.style.color = 'var(--red)'; toast('Tap again to delete'); setTimeout(() => { delete d.dataset.armed; d.style.color = ''; }, 2500); } };
    const tdDel = h('td'); tdDel.append(d);
    tr.append(h('td', null, p.month ? monthLabel(p.month) + ' ’' + p.month.slice(2, 4) : '—'), h('td', null, p.client || ''), h('td', null, p.kind || ''), h('td', 'n num', money(p.amount)), tdDel);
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
function project(m0, rate) { const out = []; let m = m0; for (let t = 0; t <= 48; t++) { out.push(m); m = m * (1 - PLAN.CHURN) + rate * PLAN.MONTHLY; } return out; }
function renderSim() {
  if (!state) return;
  const all = project(state.summary.mrr, simRate);
  const hit = all.findIndex((v) => v >= PLAN.GOAL);
  $('sim-rate').textContent = simRate;
  $('sim-months').textContent = hit < 0 ? 'over 4 years' : hit === 0 ? 'no time' : hit + (hit === 1 ? ' month' : ' months');
  const pts = all.slice(0, 13);
  const el = $('c-sim'); el.replaceChildren();
  const W = Math.max(260, el.clientWidth), H = 200, M = { t: 12, r: 6, b: 24, l: 46 };
  const maxY = Math.ceil(Math.max(PLAN.GOAL * 1.2, Math.max(...pts) * 1.1) / 500) * 500;
  const x = (i) => M.l + (W - M.l - M.r) * i / 12, y = (v) => H - M.b - (H - M.t - M.b) * v / maxY;
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  const defs = svgEl('defs', {}); const g = svgEl('linearGradient', { id: 'simg', x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(svgEl('stop', { offset: 0, 'stop-color': '#FFC933', 'stop-opacity': '.22' }), svgEl('stop', { offset: 1, 'stop-color': '#FFC933', 'stop-opacity': '0' })); defs.append(g); svg.append(defs);
  for (let v = 0; v <= maxY; v += maxY / 4) {
    svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: Math.round(y(v)) + 0.5, y2: Math.round(y(v)) + 0.5, stroke: 'rgba(255,255,255,.05)' }));
    const t = svgEl('text', { x: M.l - 8, y: y(v) + 4, 'text-anchor': 'end', fill: '#71717A', 'font-size': 11 }); t.textContent = money(v); svg.append(t);
  }
  const now = new Date();
  const lab = (i) => new Date(now.getFullYear(), now.getMonth() + i, 15).toLocaleDateString('en-US', { month: 'short' });
  for (let i = 0; i <= 12; i += W < 420 ? 3 : 2) { const t = svgEl('text', { x: x(i), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === 12 ? 'end' : 'middle', fill: '#71717A', 'font-size': 11 }); t.textContent = i === 0 ? 'Now' : lab(i); svg.append(t); }
  svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: y(PLAN.GOAL), y2: y(PLAN.GOAL), stroke: '#4ADE80', 'stroke-dasharray': '4 5', opacity: '.7' }));
  const gl = svgEl('text', { x: W - M.r, y: y(PLAN.GOAL) - 6, 'text-anchor': 'end', fill: '#4ADE80', 'font-size': 11, 'font-weight': 600 }); gl.textContent = 'Goal ' + money(PLAN.GOAL); svg.append(gl);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  svg.append(svgEl('path', { d: `${line}L${x(12)},${H - M.b}L${x(0)},${H - M.b}Z`, fill: 'url(#simg)' }));
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: '#FFC933', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  if (hit > 0 && hit <= 12) svg.append(svgEl('circle', { cx: x(hit), cy: y(all[hit]), r: 5, fill: '#4ADE80', stroke: '#161619', 'stroke-width': 2 }));
  const dot = svgEl('circle', { r: 4.5, fill: '#FFC933', stroke: '#161619', 'stroke-width': 2, opacity: 0 }); svg.append(dot);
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

// ---------- forms and controls ----------
const thisMonth = () => dayKey(Date.now()).slice(0, 7);
function setMonth() { $('pay-form').elements.month.value = thisMonth(); }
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
  if (await save('tasks', uid('t'), { title: v.slice(0, 120), area: '', done: false, order: 100 + state.items.tasks.length })) f.reset();
});
onSubmit('lead-form', async (f) => {
  const v = f.elements.name.value.trim(); if (!v) return;
  let id = slug(v); if (state.items.leads.some((l) => l.id === id)) id = id.slice(0, 32) + '-' + Date.now().toString(36).slice(-5);
  const data = { name: v.slice(0, 90), trade: f.elements.trade.value.trim(), town: f.elements.town.value.trim(), phone: f.elements.phone.value.trim(), owner: f.elements.owner.value.trim(), first: f.elements.owner.value.trim().split(' ')[0] || '', site: f.elements.site.value, status: '', called: false, notes: '', tip: '', order: 400 };
  if (await save('leads', id, data)) { f.reset(); f.hidden = true; toast('Added ' + v); }
});
onSubmit('deal-form', async (f) => {
  const v = f.elements.biz.value.trim(); if (!v) return;
  if (await save('deals', uid('d'), { name: v.slice(0, 80), trade: f.elements.trade.value.trim().slice(0, 60), area: '', stage: f.elements.stage.value, setup: PLAN.SETUP, monthly: PLAN.MONTHLY, lastTouch: dayKey(Date.now()), next: f.elements.step.value.trim().slice(0, 140), note: '' })) { f.reset(); f.hidden = true; document.querySelector('#view-pipeline details').open = false; }
});
onSubmit('pay-form', async (f) => {
  const amt = Number(f.elements.amount.value), m = f.elements.month.value, c = f.elements.client.value.trim();
  if (!c || !(amt > 0) || !m) return;
  if (await save('payments', uid('p'), { client: c.slice(0, 80), amount: Math.round(amt * 100) / 100, kind: f.elements.kind.value, month: m })) { f.reset(); setMonth(); f.closest('details').open = false; toast('Payment saved'); }
});
document.querySelector('#view-pipeline details').addEventListener('toggle', (e) => { $('deal-form').hidden = !e.target.open; });
$('add-lead-btn').addEventListener('click', () => { const f = $('lead-form'); f.hidden = !f.hidden; if (!f.hidden) f.elements.name.focus(); });
$('lead-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; leadFilter = b.dataset.f; showCount = 30; document.querySelectorAll('#lead-filters .seg').forEach((x) => x.classList.toggle('on', x === b)); renderLeads(); });
$('site-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; siteFilter = b.dataset.w; showCount = 30; document.querySelectorAll('#site-filters .seg').forEach((x) => x.classList.toggle('on', x === b)); renderLeads(); });
$('q').addEventListener('input', (e) => { query = e.target.value; showCount = 30; renderLeads(); });
$('more').addEventListener('click', () => { showCount += 30; renderLeads(); });
$('rate').addEventListener('input', (e) => { simRate = Number(e.target.value) || 1; renderSim(); });
$('refresh').addEventListener('click', load);
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/login'; });
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.filter) { leadFilter = b.dataset.filter; document.querySelectorAll('#lead-filters .seg').forEach((x) => x.classList.toggle('on', x.dataset.f === leadFilter)); if (state) renderLeads(); }
  setTab(b.dataset.goto);
}));
let lastW = window.innerWidth;
window.addEventListener('resize', () => { if (state && Math.abs(window.innerWidth - lastW) > 20) { lastW = window.innerWidth; drawMonths(state.summary.months); if (tab === 'money') renderSim(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
(() => {
  const c = $('pwcard'); if (!c || matchMedia('(hover: none)').matches) return;
  const w = c.parentElement;
  w.style.pointerEvents = 'auto';
  document.addEventListener('pointermove', (e) => { const r = w.getBoundingClientRect(); if (!r.width) return; const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight; c.style.transform = `rotateX(${14 - dy * 18}deg) rotateY(${-18 + dx * 26}deg) rotateZ(3deg)`; });
})();
setTab((location.hash || '#home').slice(1), false);
setMonth();
load();
