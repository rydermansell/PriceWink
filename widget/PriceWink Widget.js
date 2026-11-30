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

// Background: near-black, a warm glow top-right, and last 6 months of revenue as a faint line.
function background(spark, W, H) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = true; ctx.respectScreenScale = false;
  ctx.setFillColor(col(C.bg)); ctx.fillRect(new Rect(0, 0, W, H));
  for (let i = 14; i >= 1; i--) { const r = i * (H / 14); ctx.setFillColor(col(C.yellow, 0.011)); ctx.fillEllipse(new Rect(W * 0.92 - r, -H * 0.35 - r, r * 2, r * 2)); }
  for (let i = 10; i >= 1; i--) { const r = i * (H / 18); ctx.setFillColor(col(C.blue, 0.008)); ctx.fillEllipse(new Rect(-r * 0.6, H * 1.05 - r, r * 2, r * 2)); }
  // faint grid
  ctx.setFillColor(col("#FFFFFF", 0.025));
  for (let x = 0; x < W; x += W / 12) ctx.fillRect(new Rect(x, 0, 1, H));
  const vals = (spark && spark.length > 1) ? spark : [0, 0];
  const max = Math.max(1, ...vals);
  const top = H * 0.55, bot = H * 0.98;
  const pts = vals.map((v, i) => new Point(W * 0.04 + (W * 0.92) * i / (vals.length - 1), bot - (bot - top) * (v / max)));
  const area = new Path(); area.move(new Point(pts[0].x, H)); pts.forEach((p) => area.addLine(p)); area.addLine(new Point(pts[pts.length - 1].x, H)); area.closeSubpath();
  ctx.addPath(area); ctx.setFillColor(col(C.yellow, 0.06)); ctx.fillPath();
  for (const [w, a] of [[10, 0.05], [5, 0.1], [2, 0.45]]) {
    const line = new Path(); line.move(pts[0]); pts.slice(1).forEach((p) => line.addLine(p));
    ctx.addPath(line); ctx.setStrokeColor(col(C.yellow, a)); ctx.setLineWidth(w); ctx.strokePath();
  }
  const last = pts[pts.length - 1];
  ctx.setFillColor(col(C.yellow, 0.25)); ctx.fillEllipse(new Rect(last.x - 9, last.y - 9, 18, 18));
  ctx.setFillColor(col(C.yellow)); ctx.fillEllipse(new Rect(last.x - 4, last.y - 4, 8, 8));
  return ctx.getImage();
}

function progressBar(pct, width) {
  const h = 6, pad = 6;
  const ctx = new DrawContext();
  ctx.size = new Size(width + pad * 2, h + pad * 2); ctx.opaque = false; ctx.respectScreenScale = true;
  const rr = (x, w, hh, r, c) => { const p = new Path(); p.addRoundedRect(new Rect(x, pad + (h - hh) / 2, w, hh), r, r); ctx.addPath(p); ctx.setFillColor(c); ctx.fillPath(); };
  rr(pad, width, h, 3, col("#FFFFFF", 0.08));
  const w = Math.max(0, Math.min(1, pct / 100)) * width;
  if (w > 0) {
    rr(pad - 3, Math.max(w, h) + 6, h + 8, 7, col(C.yellow, 0.12));
    rr(pad - 1.5, Math.max(w, h) + 3, h + 4, 5, col(C.yellow, 0.2));
    rr(pad, Math.max(w, h), h, 3, col(C.yellow));
  }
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
  const box = r.addStack(); box.size = new Size(24, 24); box.cornerRadius = 7; box.backgroundColor = col(hex, 0.15); box.centerAlignContent();
  box.addSpacer(); symbol(box, icon, 12, hex); box.addSpacer();
  r.addSpacer(8);
  txt(r, value, Font.boldRoundedSystemFont(16), C.ink);
  r.addSpacer(5);
  txt(r, label, Font.mediumSystemFont(11), C.muted);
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
  w.backgroundImage = background(d.spark, small ? 340 : 700, small ? 340 : 330);

  const row = w.addStack(); row.layoutHorizontally();
  const left = row.addStack(); left.layoutVertically();

  const head = left.addStack(); head.centerAlignContent();
  symbol(head, "tag.fill", 11, C.yellow); head.addSpacer(5);
  txt(head, "MONTHLY REVENUE", Font.semiboldMonospacedSystemFont ? Font.semiboldMonospacedSystemFont(9.5) : Font.mediumMonospacedSystemFont(9.5), C.muted);
  left.addSpacer(small ? 4 : 3);
  txt(left, money(d.thisMonth), Font.boldRoundedSystemFont(small ? 36 : 40), C.ink);
  left.addSpacer(5);
  const diff = (d.thisMonth || 0) - (d.lastMonth || 0);
  pill(left, diff < 0 ? C.red : C.green, diff < 0 ? "arrow.down.right" : "arrow.up.right", (diff < 0 ? "-" : "+") + short(Math.abs(diff)) + " vs " + String(d.lastLabel || "last month").slice(0, 3));
  left.addSpacer();
  const barW = small ? 118 : 140;
  left.addImage(progressBar(d.goalPct, barW)).imageSize = new Size(barW + 12, 18);
  const g = left.addStack(); g.addSpacer(6);
  txt(g, d.goalPct + "% of " + short(d.goal) + " goal", Font.mediumMonospacedSystemFont(9.5), C.muted);

  if (!small) {
    row.addSpacer(14);
    const right = row.addStack(); right.layoutVertically();
    stat(right, "phone.fill", C.blue, d.callsToday ?? 0, "calls today");
    right.addSpacer(7);
    stat(right, "flame.fill", (d.followUps || 0) ? C.orange : C.green, d.followUps ?? d.coldDeals ?? 0, "follow-ups");
    right.addSpacer(7);
    stat(right, "arrow.triangle.2.circlepath", C.purple, short(d.mrr) + "/mo", "recurring");
    right.addSpacer();
    if (d.next) {
      const df = new DateFormatter(); df.dateFormat = "h:mm";
      pill(right, C.yellow, "clock.fill", df.string(new Date(d.next.start)) + "  " + d.next.title.replace(/^Optional · /, ""), 10);
    }
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
