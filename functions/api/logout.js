import { json } from '../../lib/core.js';
export const onRequestPost = () => json({ ok: true }, 200, { 'set-cookie': 'pw_s=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
