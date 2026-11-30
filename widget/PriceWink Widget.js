// PriceWink home-screen widget for the Scriptable app (iPhone).
// 1. Install "Scriptable" from the App Store.
// 2. In Scriptable, tap +, paste this whole script, and name it "PriceWink".
// 3. Replace PASTE_WIDGET_KEY_HERE below with the widget key you set in Cloudflare.
// 4. Long-press your home screen, tap Edit > Add Widget, pick Scriptable (small or medium),
//    then tap the new widget, choose Script: PriceWink.

const WIDGET_KEY = "PASTE_WIDGET_KEY_HERE";
const SITE = "https://dash.getpricewink.com";

const C = {
  bg: new Color("#09090B"), card: new Color("#161619"), line: new Color("#26262B"),
  ink: new Color("#EDEDEF"), body: new Color("#A1A1AA"), muted: new Color("#71717A"), yellow: new Color("#FFC933"), green: new Color("#4ADE80"),
};
const money = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("en-US");

async function getData() {
  const req = new Request(`${SITE}/api/widget?key=${encodeURIComponent(WIDGET_KEY)}`);
  req.timeoutInterval = 15;
  const d = await req.loadJSON();
  if (req.response && req.response.statusCode !== 200) throw new Error(d.error || "Could not load");
  return d;
}

function progressBar(pct, width) {
  const h = 6;
  const ctx = new DrawContext();
  ctx.size = new Size(width, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const track = new Path(); track.addRoundedRect(new Rect(0, 0, width, h), 3, 3);
  ctx.addPath(track); ctx.setFillColor(new Color("#1F1F23")); ctx.fillPath();
  const w = Math.max(0, Math.min(1, pct / 100)) * width;
  if (w > 0) { const bar = new Path(); bar.addRoundedRect(new Rect(0, 0, Math.max(w, h), h), 3, 3); ctx.addPath(bar); ctx.setFillColor(C.yellow); ctx.fillPath(); }
  return ctx.getImage();
}

function text(stack, s, size, color, weight) {
  const t = stack.addText(s);
  t.textColor = color;
  t.font = weight === "bold" ? Font.semiboldSystemFont(size) : weight === "medium" ? Font.mediumSystemFont(size) : Font.systemFont(size);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

async function build() {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.url = SITE;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const family = config.widgetFamily || "medium";

  let d;
  try { d = await getData(); } catch (e) {
    text(w, "PriceWink", 13, C.muted, "medium");
    w.addSpacer(6);
    text(w, "Couldn't load. Check the widget key.", 12, C.body);
    return w;
  }

  const row = w.addStack();
  row.layoutHorizontally();
  const left = row.addStack();
  left.layoutVertically();
  text(left, d.label || "Monthly revenue", 12, C.muted, "medium");
  left.addSpacer(2);
  text(left, money(d.thisMonth), family === "small" ? 30 : 34, C.ink, "bold");
  left.addSpacer(8);
  left.addImage(progressBar(d.goalPct, family === "small" ? 120 : 150)).imageSize = new Size(family === "small" ? 120 : 150, 6);
  left.addSpacer(5);
  text(left, d.goalPct + "% of " + money(d.goal) + " goal", 11, C.muted);
  const diff = d.thisMonth - d.lastMonth;
  left.addSpacer(2);
  text(left, (diff < 0 ? "-" : "+") + money(Math.abs(diff)) + " vs last month", 11, diff < 0 ? new Color("#F87171") : C.green, "medium");

  if (family !== "small") {
    row.addSpacer();
    const right = row.addStack();
    right.layoutVertically();
    const item = (label, value) => {
      text(right, label, 11, C.muted, "medium");
      text(right, value, 14, C.ink, "bold");
      right.addSpacer(3);
    };
    item("Recurring", money(d.mrr) + "/mo");
    item("Follow-ups", String(d.followUps ?? d.coldDeals));
    item("Calls today", String(d.callsToday ?? 0));
    if (d.next) {
      const t = new Date(d.next.start);
      const df = new DateFormatter(); df.dateFormat = "h:mm a";
      text(right, "Next " + df.string(t), 11, C.yellow, "medium");
      text(right, d.next.title.replace(/^Optional · /, ""), 13, C.body);
    }
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
