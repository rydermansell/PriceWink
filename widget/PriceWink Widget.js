// PriceWink home-screen widget for the Scriptable app (iPhone).
// 1. In Scriptable, open the script named "PriceWink" and paste this whole file over it.
// 2. Tap the play button once. The first time, it asks for your widget key and saves it on your phone,
//    so you never have to paste the key into this file again.
// 3. On your home screen, long-press the widget > Edit Widget > Script: PriceWink.

const WIDGET_KEY = ""; // optional: leave empty and the script will ask once
const SITE = "https://dash.getpricewink.com";
const KC = "pricewink_widget_key";

const C = {
  bg: "#09090B", ink: new Color("#EDEDEF"), body: new Color("#A1A1AA"), muted: new Color("#71717A"),
  yellow: "#FFC933", green: "#4ADE80", red: "#F87171", blue: "#60A5FA", orange: "#FB923C", purple: "#A78BFA",
};
const col = (hex, a = 1) => new Color(hex, a);
const money = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("en-US");
const short = (v) => { v = Math.round(Number(v) || 0); return v >= 1000 ? "$" + (v / 1000).toFixed(v % 1000 ? 1 : 0) + "K" : "$" + v; };

async function getKey() {
  const fromFile = WIDGET_KEY.trim();
  if (fromFile && !fromFile.startsWith("PASTE")) { Keychain.set(KC, fromFile); return fromFile; }
  if (Keychain.contains(KC)) return Keychain.get(KC);
  if (config.runsInApp) {
    const a = new Alert();
    a.title = "PriceWink widget key";
    a.message = "Paste the widget key you saved in Cloudflare. It's stored on this phone only.";
    a.addTextField("pw-...");
    a.addAction("Save");
    a.addCancelAction("Cancel");
    if ((await a.present()) === 0) { const k = a.textFieldValue(0).trim(); if (k) { Keychain.set(KC, k); return k; } }
  }
  return "";
}

async function getData(key) {
  const req = new Request(`${SITE}/api/widget?key=${encodeURIComponent(key)}`);
  req.timeoutInterval = 15;
  const d = await req.loadJSON();
  const code = req.response && req.response.statusCode;
  if (code !== 200) {
    if (code === 401 && config.runsInApp) Keychain.remove(KC);
    throw new Error(code === 401 ? "Wrong widget key. Run the script in Scriptable to enter it again." : (d.error || "Couldn't reach dashboard (" + code + ")"));
  }
  return d;
}

// Your logo (the same one as getpricewink.com), downloaded once and kept on the phone.
async function logo() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), "pricewink-logo-v3.png");
  if (fm.fileExists(path)) return fm.readImage(path);
  try { const img = await new Request(SITE + "/icon-192.png?v=3").loadImage(); fm.writeImage(path, img); return img; } catch (e) { return null; }
}

function background(W, H) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = true; ctx.respectScreenScale = false;
  ctx.setFillColor(col(C.bg)); ctx.fillRect(new Rect(0, 0, W, H));
  for (let i = 24; i >= 1; i--) { const r = i * (H / 20); ctx.setFillColor(col(C.yellow, 0.005)); ctx.fillEllipse(new Rect(W * 0.98 - r, -H * 0.55 - r, r * 2, r * 2)); }
  return ctx.getImage();
}

// Revenue bar chart: one bar per month, current month in yellow.
function barChart(vals, labels, W, H, withLabels) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const labH = withLabels ? 13 : 0, topPad = withLabels ? 14 : 2;
  const chartH = H - labH - topPad;
  const n = vals.length, slot = W / n, bw = Math.min(16, slot * 0.58);
  const max = Math.max(1, ...vals);
  ctx.setFillColor(col("#FFFFFF", 0.08)); ctx.fillRect(new Rect(0, topPad + chartH, W, 1));
  vals.forEach((v, i) => {
    const last = i === n - 1;
    const bh = v > 0 ? Math.max(4, chartH * (v / max)) : 3;
    const x = slot * i + (slot - bw) / 2, y = topPad + chartH - bh;
    const tr = new Path(); tr.addRoundedRect(new Rect(x, topPad, bw, chartH), 4, 4); ctx.addPath(tr); ctx.setFillColor(col("#FFFFFF", 0.035)); ctx.fillPath();
    const p = new Path(); p.addRoundedRect(new Rect(x, y, bw, bh), 4, 4); ctx.addPath(p);
    ctx.setFillColor(last ? col(C.yellow) : v > 0 ? col("#FFFFFF", 0.32) : col("#FFFFFF", 0.1)); ctx.fillPath();
    if (withLabels) {
      ctx.setFont(Font.mediumSystemFont(9)); ctx.setTextAlignedCenter();
      ctx.setTextColor(last ? C.ink : C.muted);
      ctx.drawTextInRect(labels[i], new Rect(slot * i, H - labH + 2, slot, labH));
      if (last && v > 0) {
        ctx.setFont(Font.mediumMonospacedSystemFont(9));
        ctx.setTextColor(col(C.yellow));
        const lw = 40; ctx.setTextAlignedRight();
        ctx.drawTextInRect(short(v), new Rect(Math.min(W - lw, x + bw - lw + 6), y - 13, lw, 12));
      }
    }
  });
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
function mini(stack, icon, hex, value, label) {
  const r = stack.addStack(); r.centerAlignContent();
  symbol(r, icon, 9, hex); r.addSpacer(4);
  txt(r, value, Font.semiboldSystemFont(11), C.ink); r.addSpacer(3);
  txt(r, label, Font.mediumSystemFont(10), C.muted);
}
const big = (n) => (Font.semiboldRoundedSystemFont ? Font.semiboldRoundedSystemFont(n) : Font.boldRoundedSystemFont(n));
const monoF = (n) => Font.mediumMonospacedSystemFont(n);

async function build() {
  const family = config.widgetFamily || "medium";
  const small = family === "small";
  const w = new ListWidget();
  w.url = SITE;
  w.setPadding(14, 15, 13, 15);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  w.backgroundImage = background(small ? 340 : 700, small ? 340 : 330);

  let d;
  try {
    const key = await getKey();
    if (!key) throw new Error("Open Scriptable and run PriceWink once to enter your widget key.");
    d = await getData(key);
  } catch (e) {
    txt(w, "PriceWink", Font.semiboldSystemFont(13), C.muted);
    w.addSpacer(6);
    const t = w.addText(e.message || String(e)); t.font = Font.systemFont(12); t.textColor = C.body;
    return w;
  }

  const spark = (d.spark && d.spark.length) ? d.spark : [d.lastMonth || 0, d.thisMonth || 0];
  const now = new Date();
  const labels = spark.map((_, i) => { const dt = new Date(now.getFullYear(), now.getMonth() - (spark.length - 1 - i), 15); return dt.toLocaleDateString("en-US", { month: "short" }).slice(0, 1); });
  const diff = (d.thisMonth || 0) - (d.lastMonth || 0);

  const row = w.addStack(); row.layoutHorizontally();
  const left = row.addStack(); left.layoutVertically();
  const head = left.addStack(); head.centerAlignContent();
  const lg = await logo();
  if (lg) { const li = head.addImage(lg); li.imageSize = new Size(16, 16); li.cornerRadius = 4.5; head.addSpacer(6); }
  txt(head, "Monthly revenue", Font.mediumSystemFont(12), C.muted);
  left.addSpacer(2);
  txt(left, money(d.thisMonth), big(small ? 32 : 36), C.ink);
  left.addSpacer(2);
  const ch = left.addStack(); ch.centerAlignContent();
  symbol(ch, diff < 0 ? "arrow.down.right" : "arrow.up.right", 8, diff < 0 ? C.red : C.green); ch.addSpacer(3);
  txt(ch, short(Math.abs(diff)), monoF(10.5), col(diff < 0 ? C.red : C.green));
  txt(ch, " vs " + String(d.lastLabel || "last month").slice(0, 3), monoF(10.5), C.muted);
  left.addSpacer();

  if (small) {
    const img = left.addImage(barChart(spark, labels, 128, 34, false)); img.imageSize = new Size(128, 34);
    left.addSpacer(6);
    txt(left, d.goalPct + "% of " + short(d.goal) + " goal", monoF(9.5), C.muted);
    return w;
  }

  const barW = 128;
  left.addImage(progressBar(d.goalPct, barW)).imageSize = new Size(barW, 4);
  left.addSpacer(5);
  const g = left.addStack(); g.size = new Size(barW, 0);
  txt(g, "Goal " + short(d.goal), Font.mediumSystemFont(10), C.muted); g.addSpacer();
  txt(g, d.goalPct + "%", monoF(10), C.body);

  row.addSpacer();
  const right = row.addStack(); right.layoutVertically(); right.size = new Size(150, 0);
  txt(right, "LAST 6 MONTHS", monoF(8.5), C.muted);
  right.addSpacer(4);
  const chart = right.addImage(barChart(spark, labels, 150, 82, true)); chart.imageSize = new Size(150, 82);
  right.addSpacer();
  const stats = right.addStack(); stats.centerAlignContent();
  mini(stats, "phone.fill", C.blue, d.callsToday ?? 0, "calls");
  stats.addSpacer();
  mini(stats, "flame.fill", (d.followUps || 0) ? C.orange : C.green, d.followUps ?? 0, "follow-ups");
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
