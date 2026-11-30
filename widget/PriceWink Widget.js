// PriceWink home-screen widget for the Scriptable app (iPhone).
// 1. Install "Scriptable" from the App Store.
// 2. In Scriptable, tap +, paste this whole script, and name it "PriceWink".
// 3. Put your widget key on the WIDGET_KEY line below (keep the quotes).
// 4. Long-press your home screen, tap Edit > Add Widget, pick Scriptable (small or medium),
//    then tap the new widget, choose Script: PriceWink.

const WIDGET_KEY = "PASTE_WIDGET_KEY_HERE";
const SITE = "https://dash.getpricewink.com";

const C = {
  bg: "#09090B", ink: new Color("#EDEDEF"), body: new Color("#A1A1AA"), muted: new Color("#71717A"),
  yellow: "#FFC933", green: "#4ADE80", red: "#F87171", blue: "#60A5FA", orange: "#FB923C", purple: "#A78BFA",
};
const col = (hex, a = 1) => new Color(hex, a);
const money = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("en-US");
const short = (v) => { v = Math.round(Number(v) || 0); return v >= 1000 ? "$" + (v / 1000).toFixed(v % 1000 ? 1 : 0) + "K" : "$" + v; };

async function getData() {
  const req = new Request(`${SITE}/api/widget?key=${encodeURIComponent(WIDGET_KEY.trim())}`);
  req.timeoutInterval = 15;
  const d = await req.loadJSON();
  if (req.response && req.response.statusCode !== 200) throw new Error(d.error || "Could not load");
  return d;
}

// Background: near-black with one soft warm glow in the top corner.
function background(W, H) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = true; ctx.respectScreenScale = false;
  ctx.setFillColor(col(C.bg)); ctx.fillRect(new Rect(0, 0, W, H));
  for (let i = 24; i >= 1; i--) { const r = i * (H / 20); ctx.setFillColor(col(C.yellow, 0.006)); ctx.fillEllipse(new Rect(W * 0.98 - r, -H * 0.5 - r, r * 2, r * 2)); }
  return ctx.getImage();
}

function progressBar(pct, width) {
  const h = 4;
  const ctx = new DrawContext();
  ctx.size = new Size(width, h); ctx.opaque = false; ctx.respectScreenScale = true;
  const bar = (w, c) => { const p = new Path(); p.addRoundedRect(new Rect(0, 0, w, h), 2, 2); ctx.addPath(p); ctx.setFillColor(c); ctx.fillPath(); };
  bar(width, col("#FFFFFF", 0.09));
  const w = Math.max(0, Math.min(1, pct / 100)) * width;
  if (w > 0) bar(Math.max(w, h), col(C.yellow));
  return ctx.getImage();
}

function txt(stack, s, font, color) {
  const t = stack.addText(String(s));
  t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
  return t;
}
function symbol(stack, name, size, tint) {
  const sf = SFSymbol.named(name); if (!sf) return null;
  sf.applyFont(Font.semiboldSystemFont(size));
  const i = stack.addImage(sf.image); i.imageSize = new Size(size, size); i.tintColor = col(tint);
  return i;
}
function pill(stack, hex, icon, label, size = 10.5) {
  const p = stack.addStack(); p.centerAlignContent();
  p.backgroundColor = col(hex, 0.14); p.cornerRadius = 7; p.setPadding(3, 7, 3, 8);
  if (icon) { symbol(p, icon, size - 1, hex); p.addSpacer(4); }
  txt(p, label, Font.semiboldSystemFont(size), col(hex));
  return p;
}
function stat(stack, icon, hex, value, label) {
  const r = stack.addStack(); r.centerAlignContent();
  const box = r.addStack(); box.size = new Size(20, 20); box.cornerRadius = 6; box.backgroundColor = col(hex, 0.14); box.centerAlignContent();
  box.addSpacer(); symbol(box, icon, 10, hex); box.addSpacer();
  r.addSpacer(8);
  const v = r.addStack(); v.layoutVertically();
  txt(v, value, Font.semiboldRoundedSystemFont ? Font.semiboldRoundedSystemFont(14) : Font.boldRoundedSystemFont(14), C.ink);
  txt(v, label, Font.mediumSystemFont(9.5), C.muted);
  r.addSpacer();
}

async function build() {
  const family = config.widgetFamily || "medium";
  const small = family === "small";
  const w = new ListWidget();
  w.url = SITE;
  w.setPadding(14, 15, 13, 15);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  let d;
  try { d = await getData(); } catch (e) {
    w.backgroundColor = col(C.bg);
    txt(w, "PriceWink", Font.semiboldSystemFont(13), C.muted);
    w.addSpacer(6);
    txt(w, "Couldn't load. Check the widget key.", Font.systemFont(12), C.body);
    return w;
  }
  w.backgroundImage = background(small ? 340 : 700, small ? 340 : 330);

  const row = w.addStack(); row.layoutHorizontally();
  const left = row.addStack(); left.layoutVertically();

  txt(left, "Monthly revenue", Font.mediumSystemFont(12), C.muted);
  left.addSpacer(2);
  txt(left, money(d.thisMonth), Font.semiboldRoundedSystemFont ? Font.semiboldRoundedSystemFont(small ? 34 : 38) : Font.boldRoundedSystemFont(small ? 34 : 38), C.ink);
  left.addSpacer(2);
  const diff = (d.thisMonth || 0) - (d.lastMonth || 0);
  const ch = left.addStack(); ch.centerAlignContent();
  txt(ch, (diff < 0 ? "\u2212" : "+") + short(Math.abs(diff)), Font.mediumMonospacedSystemFont(10.5), col(diff < 0 ? C.red : C.green));
  txt(ch, " vs " + String(d.lastLabel || "last month").slice(0, 3), Font.mediumMonospacedSystemFont(10.5), C.muted);
  left.addSpacer();
  const barW = small ? 124 : 128;
  left.addImage(progressBar(d.goalPct, barW)).imageSize = new Size(barW, 4);
  left.addSpacer(5);
  const g = left.addStack(); g.size = new Size(barW, 0); g.layoutHorizontally();
  txt(g, "Goal " + short(d.goal), Font.mediumSystemFont(10), C.muted);
  g.addSpacer();
  txt(g, d.goalPct + "%", Font.mediumMonospacedSystemFont(10), C.body);

  if (!small) {
    row.addSpacer();
    const line = row.addStack(); line.size = new Size(1, 0); line.backgroundColor = col("#FFFFFF", 0.07);
    row.addSpacer(14);
    const right = row.addStack(); right.layoutVertically(); right.size = new Size(116, 0);
    stat(right, "phone.fill", C.blue, d.callsToday ?? 0, "Calls today");
    right.addSpacer();
    stat(right, "flame.fill", (d.followUps || 0) ? C.orange : C.green, d.followUps ?? d.coldDeals ?? 0, "Follow-ups");
    right.addSpacer();
    stat(right, "arrow.triangle.2.circlepath", C.purple, short(d.mrr) + "/mo", "Recurring");
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
