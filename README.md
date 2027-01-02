# PriceWink owner dashboard (dash.getpricewink.com)

Private dashboard for PriceWink. Cloudflare Pages project `pricewink-dash`, deployed from this `dashboard` branch.

- `public/` static app (home-screen installable)
- `functions/` API: `/api/login`, `/api/data`, `/api/items`, `/api/widget`, passcode middleware
- `lib/core.js` shared logic: sessions, D1 storage, Stripe (read-only key), Google Calendar (private iCal link), the numbers
- Collections in D1: clients, deals, payments, tasks, renewals, leads, calls, dms, settings. `remind` (YYYY-MM-DD) on a lead or deal overrides its follow-up timing; `billFrom` on a client is when the monthly fee starts. `split` on a client ({total, parts:[{date, amount}]}) is a payment split over dates; payments with kind `Partial` fill it in order.
- `widget/` Scriptable widget for iPhone

Secrets (Cloudflare Pages > Settings > Variables and secrets, all encrypted): `PASSCODE`, `WIDGET_KEY`, `STRIPE_KEY` (restricted, read-only), `GCAL_ICS` (secret iCal address).
Binding: D1 `DB` -> `pricewink-dash`.
