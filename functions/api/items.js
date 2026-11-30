import { json, COLLECTIONS } from '../../lib/core.js';

// Save or delete one record: { collection, id, data } or { collection, id, delete: true }
export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { collection, id } = b || {};
  if (!COLLECTIONS.includes(collection)) return json({ error: 'Unknown list' }, 400);
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(id)) return json({ error: 'Bad id' }, 400);
  if (b.delete === true) {
    await env.DB.prepare('DELETE FROM items WHERE collection = ? AND id = ?').bind(collection, id).run();
    return json({ ok: true });
  }
  if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return json({ error: 'Bad data' }, 400);
  const { id: _drop, _updated, ...data } = b.data;
  const text = JSON.stringify(data);
  if (text.length > 20000) return json({ error: 'Too large' }, 413);
  await env.DB.prepare("INSERT INTO items (collection, id, data, updated) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated = excluded.updated")
    .bind(collection, id, text).run();
  return json({ ok: true });
}
