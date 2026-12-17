// Local or self-hosted server. On Netlify, netlify/functions/app.mjs is used instead.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { openDb } from './lib/db.js';
import { createApp, send } from './lib/app.js';

export { normalizePhone, validate } from './lib/app.js';

const root = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PORT = Number(env.PORT) || 3000;
const BASE = (env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SETUP_CODE = env.SETUP_CODE || randomBytes(9).toString('base64url');
const db = openDb(env.DATA_DIR || join(root, 'data'));
const handle = createApp({
  db, base: BASE, setupCode: SETUP_CODE, webhook: env.NOTIFY_WEBHOOK_URL, pixel: env.META_PIXEL_ID, trustProxy: Boolean(env.TRUST_PROXY),
  whatsapp: (env.MAWQI3I_WHATSAPP || '').replace(/\D/g, ''),
});

const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };
const STATIC = ['/styles.css', '/app.js', '/preview.js', '/pixel.js', '/crm.css', '/crm.js', '/assets/logo.png', '/assets/icon.png'];

export const server = http.createServer(async (req, res) => {
  const later = [];
  try {
    const path = req.url.split('?')[0];
    if ((req.method === 'GET' || req.method === 'HEAD') && STATIC.includes(path)) {
      return send(res, 200, await readFile(join(root, 'public', path)), TYPES[extname(path)], { 'Cache-Control': 'no-cache' });
    }
    await handle(req, res, later);
    later.forEach((task) => task());
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, e.status || 500, 'Something went wrong.', 'text/plain');
  }
});

db.dailyBackup();
setInterval(() => { try { db.dailyBackup(); } catch (e) { console.error('Backup failed:', e.message); } }, 3_600_000).unref();

server.listen(PORT, env.HOST || undefined, () => {
  console.log(`Mawqi3i running at ${BASE}  (admin: ${BASE}/admin)`);
  if (!db.userCount()) console.log(`First run: open ${BASE}/admin and create your super admin. Setup code: ${SETUP_CODE}`);
});
