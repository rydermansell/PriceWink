import { validSession, json } from '../lib/core.js';

// Everything is private except the login page, its API, the widget feed (own key), the website form intake (write-only) and app icons.
const OPEN = new Set(['/login', '/login.html', '/api/login', '/api/widget', '/api/site-lead', '/manifest.webmanifest', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/favicon.svg', '/inter-tight.woff2']);

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  let res;
  if (OPEN.has(url.pathname) || await validSession(request, env)) {
    res = await next();
  } else if (url.pathname.startsWith('/api/')) {
    res = json({ error: 'Signed out' }, 401);
  } else {
    res = Response.redirect(url.origin + '/login', 302);
  }
  res = new Response(res.body, res);
  res.headers.set('x-frame-options', 'DENY');
  res.headers.set('referrer-policy', 'no-referrer');
  res.headers.set('x-content-type-options', 'nosniff');
  res.headers.set('x-robots-tag', 'noindex, nofollow');
  if (!/\.(png|svg|ico|woff2)$/.test(url.pathname)) res.headers.set('cache-control', 'no-cache, must-revalidate');
  return res;
}
