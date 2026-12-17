// Netlify has no disk that lasts, so the SQLite file lives in Netlify Blobs.
// Each request loads it, works on it, and saves it only if nobody else saved in
// between (compare-and-swap on the ETag). If someone did, the request is run
// again on the newer copy, so no change is ever overwritten.
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openDb, BACKUP_NAME } from './db.js';
import { createApp } from './app.js';
import { qatarDay } from './billing.js';

const KEY = 'db';
const TRIES = 8;
const PUBLIC_PAGES = ['/', '/ar', '/privacy', '/ar/privacy'];

function response() {
  const headers = new Headers();
  const res = {
    status: 200, body: null, headersSent: false,
    setHeader: (k, v) => headers.set(k, v),
    writeHead(status, extra = {}) {
      res.status = status;
      res.headersSent = true;
      for (const [k, v] of Object.entries(extra)) if (v !== undefined) headers.set(k, v);
    },
    end(body) { res.body = body ?? null; },
    toResponse: (method) => new Response(method === 'HEAD' || res.status === 303 ? null : res.body, { status: res.status, headers }),
  };
  return res;
}

const plain = (status, text) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Backups are stored next to the database in Blobs. */
function withBlobBackups(db, dir, store) {
  const localBackup = db.backup;
  db.backup = async (label) => {
    const name = localBackup(label);
    await store.set(`backups/${name}`, readFileSync(join(dir, 'backups', name)));
    return name;
  };
  db.backups = async () => (await store.list({ prefix: 'backups/' })).blobs
    .map((b) => b.key.slice('backups/'.length))
    .filter((name) => BACKUP_NAME.test(name))
    .map((name) => ({ name, size: 0, time: `${name.match(/\d{4}-\d{2}-\d{2}/)?.[0]}T09:00:00.000Z` }))
    .sort((a, b) => b.name.localeCompare(a.name));
  db.readBackup = async (name) => {
    if (!BACKUP_NAME.test(name)) return null;
    const data = await store.get(`backups/${name}`, { type: 'arrayBuffer' });
    return data ? Buffer.from(data) : null;
  };
  return db;
}

export function createHandler(getStore, env) {
  return async function handler(request, context = {}) {
    const url = new URL(request.url);
    const method = request.method;
    const admin = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
    if (admin && !env.SETUP_CODE) return plain(500, 'Add SETUP_CODE in the Netlify environment variables, then redeploy.');

    const sent = method === 'POST' ? Buffer.from(await request.arrayBuffer()) : Buffer.alloc(0);
    const req = {
      method, url: url.pathname + url.search,
      headers: { ...Object.fromEntries(request.headers), host: url.host },
      socket: { remoteAddress: context.ip },
      async *[Symbol.asyncIterator]() { if (sent.length) yield sent; },
    };
    const config = {
      base: (env.BASE_URL || env.URL || url.origin).replace(/\/$/, ''),
      whatsapp: (env.MAWQI3I_WHATSAPP || '').replace(/\D/g, ''),
      setupCode: env.SETUP_CODE || randomBytes(9).toString('base64url'),
      webhook: env.NOTIFY_WEBHOOK_URL,
      pixel: env.META_PIXEL_ID || '',
    };

    try {
      if (method !== 'POST' && PUBLIC_PAGES.includes(url.pathname)) { // no database needed
        const res = response();
        await createApp({ ...config, db: null })(req, res);
        return res.toResponse(method);
      }

      const store = getStore();
      for (let attempt = 0; attempt < TRIES; attempt += 1) {
        const dir = mkdtempSync(join(tmpdir(), 'mq-'));
        let db;
        try {
          const saved = await store.getWithMetadata(KEY, { type: 'arrayBuffer', consistency: 'strong' });
          if (saved && !saved.etag) throw new Error('Stored database has no ETag; refusing to overwrite it.');
          if (saved) writeFileSync(join(dir, 'mawqi3i.db'), Buffer.from(saved.data));
          db = withBlobBackups(openDb(dir, { journal: 'DELETE' }), dir, store);
          const before = db.changes();
          const res = response();
          const later = [];
          await createApp({ ...config, db })(req, res, later);
          const changed = !saved || db.changes() !== before;
          db.close();
          db = null;

          if (changed) {
            const bytes = readFileSync(join(dir, 'mawqi3i.db'));
            const { modified } = await store.set(KEY, bytes, saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
            if (!modified) { // someone saved first: run the request again on their copy
              await new Promise((r) => setTimeout(r, 40 * (attempt + 1) + Math.random() * 120));
              continue;
            }
            // A failed backup must not turn a saved change into an error.
            await store.set(`backups/mawqi3i-${qatarDay()}-daily.db`, bytes, { onlyIfNew: true }).catch((e) => console.error('Backup failed:', e.message));
          }
          for (const task of later) await task();
          return res.toResponse(method);
        } finally {
          db?.close();
          rmSync(dir, { recursive: true, force: true });
        }
      }
      return plain(503, 'The system is busy. Please try again.');
    } catch (e) {
      console.error(e);
      return plain(e.status || 500, 'Something went wrong.');
    }
  };
}
