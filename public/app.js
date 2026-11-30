'use strict';
const TZ = 'America/New_York';
const STAGES = ['Lead', 'Pitched', 'Demo sent', 'Deciding', 'Won'];
const PLAN = { GOAL: 1000, MONTHLY: 99, SETUP: 249, FOUND_PRICE: 199, CHURN: 0.03 };
const $ = (id) => document.getElementById(id);
const money = (v) => '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
const signed = (v) => (v < 0 ? '−' : '+') + money(Math.abs(v));
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + name); s.append(u); return s; };
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDate = (d, o) => new Date(d).toLocaleDateString('en-US', { timeZone: TZ, ...o });
const fmtTime = (d) => new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const monthLabel = (key, long) => new Date(key + '-15T12:00:00Z').toLocaleDateString('en-US', { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined, timeZone: 'UTC' });
const svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

let state = null;
let simRate = 2;

// ---------- data ----------
async function load() {
  $('refresh').classList.add('spin');
  try {
    const r = await fetch('/api/data', { credentials: 'same-origin' });
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not load');
    state = d;
    render();
    $('banner').hidden = true;
  } catch (e) {
    showBanner('Couldn’t refresh: ' + e.message);
  } finally {
    $('refresh').classList.remove('spin');
  }
}
function showBanner(t) { $('banner').textContent = t; $('banner').hidden = false; }

async function save(collection, id, data) {
  const r = await fetch('/api/items', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ collection, id, data }) });
  if (r.status === 401) { location.href = '/login'; return false; }
  if (!r.ok) { showBanner('That didn’t save. Try again.'); return false; }
  await load();
  return true;
}
async function remove(collection, id) {
  const r = await fetch('/api/items', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ collection, id, delete: true }) });
  if (!r.ok) { showBanner('That didn’t delete. Try again.'); return; }
  await load();
}
const clean = (row) => { const o = { ...row }; delete o.id; delete o._updated; return o; };

// ---------- render ----------
function render() {
  const s = state.summary, it = state.items;
  $('today-label').textContent = fmtDate(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' });
  document.querySelectorAll('.sk').forEach((e) => e.classList.remove('sk'));

  $('m-label').textContent = s.monthLabel;
  $('m-total').textContent = money(s.thisMonth);
  $('m-change').textContent = signed(s.change);
  $('m-last').textContent = s.lastLabel;
  $('m-goal').textContent = money(s.goal);
  $('m-pct').textContent = s.goalPct + '%';
  requestAnimationFrame(() => { $('m-bar').style.width = Math.min(100, Math.max(0, s.goalPct)) + '%'; });
  drawMonths(s.months);

  $('k-mrr').textContent = money(s.mrr);
  $('k-active').textContent = s.activeClients;
  $('k-earned').textContent = money(s.earnedAll);
  $('k-stripe').textContent = money(s.earnedStripe);
  $('k-pipe').textContent = '+' + money(s.pipelineMrr);
  $('k-open').textContent = s.openDeals;
  $('k-tax').textContent = money(s.taxReserve);
  $('k-cold').textContent = s.coldDeals;
  $('k-founding').textContent = s.foundingLeft;

  renderFollowups(s.followups);
  renderCalendar(state.calendar);
  renderTasks(it.tasks);
  renderPipeline(it.deals);
  renderClients(it.clients, it.payments);
  renderDomains(it.renewals);
  renderLedger(it.payments);
  renderStripe(state.stripe, s.stripe);
  renderSim();
  $('updated').textContent = 'Updated ' + fmtTime(Date.now());
}

function drawMonths(months) {
  const el = $('c-months'); el.replaceChildren();
  const W = Math.max(240, el.clientWidth), H = 150, top = 20, bottom = 22;
  const max = Math.max(1, ...months.map((m) => m.total));
  const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  svg.append(svgEl('line', { x1: 0, x2: W, y1: H - bottom + 0.5, y2: H - bottom + 0.5, stroke: '#1F2B40' }));
  const slot = W / months.length, bw = Math.min(44, slot * 0.6);
  months.forEach((m, i) => {
    const bh = m.total ? Math.max(2, (H - top - bottom) * (m.total / max)) : 0;
    const x = slot * i + (slot - bw) / 2, y = H - bottom - bh;
    svg.append(svgEl('rect', { x, y, width: bw, height: bh, rx: 3, fill: i === months.length - 1 ? '#FFC933' : '#2A3850' }));
    if (m.total) { const t = svgEl('text', { x: x + bw / 2, y: y - 6, 'text-anchor': 'middle', fill: '#B4BCCB', 'font-size': 11 }); t.textContent = money(m.total); svg.append(t); }
    const l = svgEl('text', { x: x + bw / 2, y: H - 5, 'text-anchor': 'middle', fill: '#7D879A', 'font-size': 11 }); l.textContent = monthLabel(m.month); svg.append(l);
  });
  el.append(svg);
}

function renderFollowups(list) {
  const el = $('followups'); el.replaceChildren();
  if (!list.length) { el.append(h('li', 'empty', 'No open deals.')); return; }
  for (const r of list.slice(0, 7)) {
    const li = h('li', 'row');
    li.append(h('span', 'dot' + (r.days == null || r.days >= 5 ? ' on' : '')));
    const m = h('div', 'row-m');
    m.append(h('div', 'row-t', r.name), h('div', 'row-s', r.stage + (r.next ? ' · ' + r.next : '')));
    const b = h('button', 'btn sm'); b.type = 'button'; b.append(icon('check'), document.createTextNode('Contacted'));
    b.setAttribute('aria-label', 'Mark ' + r.name + ' as contacted today');
    b.onclick = () => { const d = state.items.deals.find((x) => x.id === r.id); if (!d) return; b.disabled = true; save('deals', d.id, { ...clean(d), lastTouch: state.today }); };
    li.append(m, h('span', 'age', r.days == null ? 'New' : r.days + 'd'), b);
    el.append(li);
  }
}

function renderCalendar(cal) {
  const el = $('calendar'); el.replaceChildren();
  if (!cal.configured) { el.append(h('p', 'empty', 'Add your Google Calendar link in Cloudflare to show your week here.')); return; }
  if (cal.error) { el.append(h('p', 'empty', 'Couldn’t load your calendar: ' + cal.error)); return; }
  if (!cal.events.length) { el.append(h('p', 'empty', 'Nothing scheduled in the next 7 days.')); return; }
  const todayK = state.today;
  let lastDay = '';
  for (const e of cal.events) {
    const dayK = e.allDay ? e.start : new Date(e.start).toLocaleDateString('en-CA', { timeZone: TZ });
    if (dayK !== lastDay) {
      lastDay = dayK;
      el.append(h('div', 'cal-d', dayK === todayK ? 'Today' : new Date(dayK + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })));
    }
    const opt = e.title.startsWith('Optional · ');
    const row = h('div', 'cal-e' + (opt ? ' opt' : ''));
    row.append(h('span', 'cal-t', e.allDay ? 'All day' : fmtTime(e.start)));
    const n = h('span', 'cal-n');
    if (opt) n.append(h('b', null, 'Optional'), document.createTextNode(e.title.slice(11))); else n.textContent = e.title;
    row.append(n);
    el.append(row);
  }
}

function renderTasks(tasks) {
  const el = $('tasks'); el.replaceChildren();
  const rows = [...tasks].sort((a, b) => ((a.done === true) - (b.done === true)) || ((Number(a.order) || 0) - (Number(b.order) || 0)));
  if (!rows.length) { el.append(h('p', 'empty', 'Nothing on the list.')); return; }
  for (const t of rows) {
    const done = t.done === true;
    const row = h('div', 'task' + (done ? ' done' : ''));
    const c = h('button', 'check'); c.type = 'button'; c.append(icon('check'));
    c.setAttribute('aria-label', (done ? 'Mark not done: ' : 'Mark done: ') + t.title);
    c.onclick = () => { row.classList.toggle('done'); c.disabled = true; save('tasks', t.id, { ...clean(t), done: !done }); };
    row.append(c, h('span', 'task-t', t.title));
    if (t.area) row.append(h('span', 'tag', t.area));
    if (done) { const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Remove ' + t.title); d.append(icon('x')); d.onclick = () => remove('tasks', t.id); row.append(d); }
    el.append(row);
  }
}

function moveBtn(label, deal, to, opts = {}) {
  const b = h('button', 'btn sm' + (opts.primary ? ' pri' : '')); b.type = 'button';
  if (opts.left) b.append(icon('left'));
  b.append(document.createTextNode(label));
  if (opts.right) b.append(icon('right'));
  b.setAttribute('aria-label', 'Move ' + deal.name + ' to ' + to);
  b.onclick = async () => {
    b.disabled = true;
    const ok = await save('deals', deal.id, { ...clean(deal), stage: to, lastTouch: state.today });
    if (ok && to === 'Won' && !state.items.clients.some((c) => c.id === deal.id || String(c.name).toLowerCase() === String(deal.name).toLowerCase())) {
      const founding = state.summary.foundingLeft > 0;
      await save('clients', deal.id, { name: deal.name, owner: '', area: deal.area || '', plan: 'Website + quote tool', monthly: Number(deal.monthly) || PLAN.MONTHLY, setup: founding ? PLAN.FOUND_PRICE : (Number(deal.setup) || PLAN.SETUP), founding, start: state.today, site: '', status: 'Active' });
    }
  };
  return b;
}

function renderPipeline(deals) {
  const st = $('stages'); st.replaceChildren();
  for (const s of STAGES) { const sp = h('span', null, s); sp.append(h('b', null, String(deals.filter((d) => d.stage === s).length))); st.append(sp); }
  const el = $('board'); el.replaceChildren();
  STAGES.forEach((s, si) => {
    const col = h('div', 'col');
    const list = deals.filter((d) => d.stage === s);
    const hd = h('div', 'col-h'); hd.append(h('span', null, s), h('b', null, String(list.length))); col.append(hd);
    if (!list.length) col.append(h('div', 'empty', 'None'));
    for (const d of list) {
      const card = h('div', 'deal');
      card.append(h('div', 'deal-n', d.name));
      const sv = Number(d.setup) || 0, mo = Number(d.monthly) || 0;
      card.append(h('div', 'deal-m', [d.trade, mo || sv ? money(sv) + ' + ' + money(mo) + '/mo' : 'Referral partner'].filter(Boolean).join(' · ')));
      if (d.next) card.append(h('div', 'deal-x', d.next));
      const a = h('div', 'deal-a');
      if (si > 0) a.append(moveBtn('Back', d, STAGES[si - 1], { left: true }));
      if (si === 3) a.append(moveBtn('Won', d, 'Won', { primary: true }));
      else if (si < STAGES.length - 1) a.append(moveBtn('Next', d, STAGES[si + 1], { right: true }));
      if (s !== 'Won') a.append(moveBtn('Lost', d, 'Lost'));
      card.append(a);
      col.append(card);
    }
    el.append(col);
  });
}

function renderClients(clients, payments) {
  const el = $('client-list'); el.replaceChildren();
  if (!clients.length) { el.append(h('div', 'card empty', 'No clients yet. Mark a deal Won and it appears here.')); return; }
  const key = (s) => String(s || '').trim().toLowerCase();
  const todayMs = Date.parse(state.today + 'T00:00:00Z');
  for (const c of clients) {
    const paid = payments.filter((p) => key(p.client) === key(c.name)).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const days = c.start ? Math.max(0, Math.round((todayMs - Date.parse(c.start + 'T00:00:00Z')) / 864e5)) : null;
    const card = h('div', 'card');
    const top = h('div', 'cl-top');
    top.append(h('div', 'cl-n', c.name), h('span', 'label', [c.status || 'Active', c.founding === true ? 'Founding' : ''].filter(Boolean).join(' · ')));
    card.append(top);
    const sub = [c.owner, c.area].filter(Boolean).join(' · ');
    if (sub) card.append(h('div', 'note', sub));
    const kv = h('div', 'kv');
    for (const [l, v] of [['Monthly', money(c.monthly)], ['Paid so far', money(paid)], ['Client for', days == null ? '—' : days + (days === 1 ? ' day' : ' days')]]) { const d = h('div'); d.append(h('span', null, l), h('b', null, v)); kv.append(d); }
    card.append(kv);
    const f = h('div', 'foot-row'); f.append(h('span', null, c.plan || ''));
    const site = String(c.site || '');
    if (site.startsWith('https://') || site.startsWith('http://')) { const a = h('a', 'link'); a.href = site; a.target = '_blank'; a.rel = 'noopener'; a.append(document.createTextNode(site.replace(/^https?:\/\/(www\.)?/, '')), icon('arrow')); f.append(a); }
    card.append(f);
    el.append(card);
  }
}

function renderDomains(list) {
  const el = $('domains'); el.replaceChildren();
  if (!list.length) { el.append(h('p', 'empty', 'No domains tracked yet.')); return; }
  const todayMs = Date.parse(state.today + 'T00:00:00Z');
  const rows = list.map((r) => ({ ...r, days: Math.round((Date.parse(r.renews + 'T00:00:00Z') - todayMs) / 864e5) })).sort((a, b) => a.days - b.days);
  for (const r of rows) {
    const row = h('div', 'ren');
    const top = h('div', 'ren-top'); top.append(h('b', null, r.name), h('span', null, isNaN(r.days) ? '—' : r.days + ' days'));
    row.append(top, h('div', 'note', (r.what || '') + (r.renews ? ' · renews ' + new Date(r.renews + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '')));
    const bar = h('div', 'bar'); const i = h('i', r.days <= 30 ? 'y' : ''); bar.append(i); row.append(bar);
    el.append(row);
    requestAnimationFrame(() => { i.style.width = (isNaN(r.days) ? 0 : Math.max(2, Math.min(100, (365 - r.days) / 365 * 100))) + '%'; });
  }
}

function renderLedger(payments) {
  const el = $('ledger'); el.replaceChildren();
  const rows = [...payments].sort((a, b) => String(b.month).localeCompare(String(a.month)));
  if (!rows.length) { const tr = h('tr'); const td = h('td', 'empty', 'No payments logged yet.'); td.colSpan = 5; tr.append(td); el.append(tr); return; }
  for (const p of rows) {
    const tr = h('tr');
    const d = h('button', 'del'); d.type = 'button'; d.setAttribute('aria-label', 'Delete payment'); d.append(icon('x'));
    d.onclick = () => { if (d.dataset.armed) remove('payments', p.id); else { d.dataset.armed = '1'; d.style.color = '#FFC933'; setTimeout(() => { delete d.dataset.armed; d.style.color = ''; }, 2500); } };
    const tdDel = h('td'); tdDel.append(d);
    tr.append(h('td', null, p.month ? monthLabel(p.month, true) : '—'), h('td', null, p.client || ''), h('td', null, p.kind || ''), h('td', 'n', money(p.amount)), tdDel);
    el.append(tr);
  }
}

function renderStripe(info, s) {
  const st = $('stripe-status'); st.replaceChildren();
  const dot = h('span', 'dot' + (info.configured && !info.error ? ' on' : ''));
  st.append(dot, document.createTextNode(!info.configured ? 'Not set up' : info.error ? 'Error' : 'Live'));
  if (info.error) showBanner('Stripe: ' + info.error);
  const ok = info.configured && !info.error;
  $('s-mrr').textContent = ok ? money(s.mrr) : '—';
  $('s-active').textContent = ok ? s.activeSubs : '—';
  $('s-payments').textContent = ok ? s.payments : '—';
  $('s-failed').textContent = ok ? s.failed30 : '—';
  $('s-pastdue').textContent = ok ? s.pastDue : '—';
}

// ---------- growth projection ----------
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
  for (let v = 0; v <= maxY; v += maxY / 4) {
    svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: Math.round(y(v)) + 0.5, y2: Math.round(y(v)) + 0.5, stroke: '#1F2B40' }));
    const t = svgEl('text', { x: M.l - 8, y: y(v) + 4, 'text-anchor': 'end', fill: '#7D879A', 'font-size': 11 }); t.textContent = money(v); svg.append(t);
  }
  const now = new Date();
  const lab = (i) => new Date(now.getFullYear(), now.getMonth() + i, 15).toLocaleDateString('en-US', { month: 'short' });
  for (let i = 0; i <= 12; i += W < 420 ? 3 : 2) { const t = svgEl('text', { x: x(i), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === 12 ? 'end' : 'middle', fill: '#7D879A', 'font-size': 11 }); t.textContent = i === 0 ? 'Now' : lab(i); svg.append(t); }
  svg.append(svgEl('line', { x1: M.l, x2: W - M.r, y1: y(PLAN.GOAL), y2: y(PLAN.GOAL), stroke: '#5A6A88', 'stroke-dasharray': '3 4' }));
  const gl = svgEl('text', { x: W - M.r, y: y(PLAN.GOAL) - 6, 'text-anchor': 'end', fill: '#B4BCCB', 'font-size': 11 }); gl.textContent = 'Goal ' + money(PLAN.GOAL); svg.append(gl);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  svg.append(svgEl('path', { d: `${line}L${x(12)},${H - M.b}L${x(0)},${H - M.b}Z`, fill: 'rgba(255,201,51,.07)' }));
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: '#FFC933', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const dot = svgEl('circle', { r: 4, fill: '#FFC933', stroke: '#111A2B', 'stroke-width': 2, opacity: 0 }); svg.append(dot);
  const tip = h('div', 'tip');
  const hit2 = svgEl('rect', { x: M.l, y: 0, width: Math.max(0, W - M.l - M.r), height: H, fill: 'transparent' });
  const show = (ev) => {
    const b = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(12, Math.round((ev.clientX - b.left - M.l) / (W - M.l - M.r) * 12)));
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i])); dot.setAttribute('opacity', 1);
    tip.textContent = (i === 0 ? 'Now' : lab(i)) + ': ' + money(pts[i]) + '/mo';
    tip.style.left = Math.max(60, Math.min(W - 60, x(i))) + 'px'; tip.style.top = y(pts[i]) + 'px'; tip.style.opacity = 1;
  };
  hit2.addEventListener('pointermove', show); hit2.addEventListener('pointerdown', show);
  hit2.addEventListener('pointerleave', () => { dot.setAttribute('opacity', 0); tip.style.opacity = 0; });
  svg.append(hit2);
  el.append(svg, tip);
}

// ---------- forms and controls ----------
const thisMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7);
function setMonth() { $('pay-form').elements.month.value = thisMonth(); }
function onSubmit(id, fn) {
  $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try { await fn(e.target); } finally { btn.disabled = false; }
  });
}
onSubmit('task-form', async (f) => {
  const v = f.elements.todo.value.trim(); if (!v) return;
  if (await save('tasks', uid('t'), { title: v.slice(0, 120), area: '', done: false, order: 100 + state.items.tasks.length })) f.reset();
});
onSubmit('deal-form', async (f) => {
  const v = f.elements.biz.value.trim(); if (!v) return;
  if (await save('deals', uid('d'), { name: v.slice(0, 80), trade: f.elements.trade.value.trim().slice(0, 60), area: '', stage: f.elements.stage.value, setup: PLAN.SETUP, monthly: PLAN.MONTHLY, lastTouch: state.today, next: f.elements.step.value.trim().slice(0, 140), note: '' })) { f.reset(); f.closest('details').open = false; }
});
onSubmit('pay-form', async (f) => {
  const amt = Number(f.elements.amount.value), m = f.elements.month.value, c = f.elements.client.value.trim();
  if (!c || !(amt > 0) || !m) return;
  if (await save('payments', uid('p'), { client: c.slice(0, 80), amount: Math.round(amt * 100) / 100, kind: f.elements.kind.value, month: m })) { f.reset(); setMonth(); f.closest('details').open = false; }
});
$('rate').addEventListener('input', (e) => { simRate = Number(e.target.value) || 1; renderSim(); });
$('refresh').addEventListener('click', load);
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/login'; });

const navBtns = [...document.querySelectorAll('.nav button')];
navBtns.forEach((b) => b.addEventListener('click', () => document.getElementById(b.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' })));
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) navBtns.forEach((b) => b.classList.toggle('on', b.dataset.go === e.target.id)); }, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main .sec').forEach((s) => io.observe(s));

let lastW = window.innerWidth;
window.addEventListener('resize', () => { if (state && Math.abs(window.innerWidth - lastW) > 20) { lastW = window.innerWidth; drawMonths(state.summary.months); renderSim(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
setMonth();
load();
