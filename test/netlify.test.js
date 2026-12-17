// Runs the Netlify function against an in-memory stand-in for Netlify Blobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../lib/netlify.js';

function fakeStore() {
  const map = new Map();
  let n = 0;
  const wait = () => new Promise((r) => setTimeout(r, Math.random() * 10));
  return {
    map,
    async getWithMetadata(key) { await wait(); const v = map.get(key); return v ? { data: v.data, etag: v.etag, metadata: {} } : null; },
    async get(key) { return map.get(key)?.data ?? null; },
    async set(key, value, opts = {}) {
      await wait();
      const cur = map.get(key);
      if ((opts.onlyIfNew && cur) || (opts.onlyIfMatch && cur?.etag !== opts.onlyIfMatch)) return { modified: false };
      const etag = `"${++n}"`;
      map.set(key, { data: Uint8Array.from(value).buffer, etag });
      return { modified: true, etag };
    },
    async list({ prefix }) { return { blobs: [...map.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
  };
}

const base = 'https://example.netlify.app';
const store = fakeStore();
const handler = createHandler(() => store, { SETUP_CODE: 'test-setup-code' });
const get = (path, cookie = '') => handler(new Request(base + path, { headers: { cookie } }), { ip: '10.0.0.1' });
const lead = (name, whatsapp, ip) => handler(new Request(`${base}/api/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, category: 'cafe', whatsapp }) }), { ip });
const form = (path, fields, cookie = '', ip = '10.0.0.1') => handler(new Request(base + path, { method: 'POST', headers: { cookie, origin: base }, body: new URLSearchParams(fields) }), { ip });

test('public pages do not touch storage', async () => {
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/ar')).status, 200);
  assert.equal(store.map.size, 0);
});

test('data persists between requests and simultaneous writes are all kept', async () => {
  const results = await Promise.all([1, 2, 3, 4, 5].map((i) => lead(`Shop ${i}`, `5500000${i}`, `10.0.1.${i}`)));
  assert.deepEqual(results.map((r) => r.status), [201, 201, 201, 201, 201]);

  const setup = await form('/admin/setup', { code: 'test-setup-code', name: 'Boss', email: 'boss@example.test', password: 'test-only-boss-pass' });
  assert.equal(setup.status, 303);
  assert.match(setup.headers.get('set-cookie'), /Secure/);
  const cookie = setup.headers.get('set-cookie').split(';')[0];
  const list = await (await get('/admin/leads', cookie)).text();
  for (let i = 1; i <= 5; i += 1) assert.match(list, new RegExp(`Shop ${i}<`));

  assert.equal((await form('/admin/backups', {}, cookie)).status, 303);
  const backups = await (await get('/admin/backups', cookie)).text();
  const name = backups.match(/mawqi3i-[\w-]+-manual\.db/)[0];
  const file = Buffer.from(await (await get(`/admin/backups/${name}`, cookie)).arrayBuffer());
  assert.equal(file.subarray(0, 15).toString(), 'SQLite format 3');
  assert.ok([...store.map.keys()].some((k) => k.endsWith('-daily.db')));
});

test('wrong passwords are limited across requests', async () => {
  let status;
  for (let i = 0; i < 9; i += 1) status = (await form('/admin/login', { email: 'boss@example.test', password: 'wrong-password' }, '', '10.0.9.9')).status;
  assert.equal(status, 429);
});

test('admin refuses to run without a setup code', async () => {
  const bare = createHandler(() => fakeStore(), {});
  assert.equal((await bare(new Request(`${base}/admin`))).status, 500);
});

test('the Meta Pixel loads on the home page only when configured', async () => {
  const off = await get('/');
  assert.ok(!(await off.text()).includes('pixel.js'));
  assert.ok(!off.headers.get('content-security-policy').includes('facebook'));
  const on = createHandler(() => fakeStore(), { META_PIXEL_ID: '1204262092541108' });
  const page = await on(new Request(`${base}/`));
  assert.match(await page.text(), /pixel\.js" data-id="1204262092541108"/);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self' https:\/\/connect\.facebook\.net/);
  assert.ok(!(await (await on(new Request(`${base}/admin/login`))).headers.get('content-security-policy') ?? '').includes('facebook'));
  assert.match(await (await on(new Request(`${base}/privacy`))).text(), /Meta Pixel/);
  assert.ok(!(await (await on(new Request(`${base}/?x=1`, { method: 'GET' }))).text()).includes('fbq(\'init\', \'<'));
});
