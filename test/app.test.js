import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'mq-'));
process.env.PORT = '3911';
process.env.SETUP_CODE = 'test-setup-code';
const links = [];
const log = console.log;
console.log = (m) => links.push(String(m));
const { server, normalizePhone, validate } = await import('../server.js');
const { renderSite } = await import('../lib/generate.js');
const base = 'http://localhost:3911';
// Throwaway accounts in a temporary database.
const BOSS = { email: 'boss@example.test', password: 'test-only-boss-pass' };
const AGENT = { email: 'agent@example.test', password: 'test-only-agent-pass' };
const form = (path, fields, cookie = '', origin = base) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { Cookie: cookie, Origin: origin }, body: new URLSearchParams(fields) });
const page = (path, cookie = '') => fetch(base + path, { redirect: 'manual', headers: { Cookie: cookie } });
const session = (res) => res.headers.get('set-cookie')?.split(';')[0] || '';
after(() => { console.log = log; server.close(); });

const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('phone numbers', () => {
  assert.equal(normalizePhone('5512 3456'), '97455123456');
  assert.equal(normalizePhone('+966 50 123 4567'), '966501234567');
  assert.equal(normalizePhone('٥٥١٢٣٤٥٦'), '97455123456');
  assert.equal(normalizePhone('123'), '');
});

test('required fields', () => {
  assert.deepEqual(validate({ category: '__proto__' }).errors, ['name', 'category', 'whatsapp']);
});

test('generated site escapes input and follows language', () => {
  const html = renderSite({ name: '<script>x</script>', category: 'cafe', language: 'ar' });
  assert.ok(!html.includes('<script>x'));
  assert.ok(html.includes('dir="rtl"'));
});

test('lead → preview → CRM → publish → cancel, with permissions', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/ar')).status, 200);
  assert.equal((await post('/api/requests', { name: 'x' })).status, 422);
  assert.equal((await post('/api/requests', { name: 'Pearl Cafe', category: 'cafe', whatsapp: '55123456', inspiration: 'example.com/menu', source: '=cmd' })).status, 201);
  const token = links.join('\n').match(/\/p\/([\w-]{22})/)[1];
  const preview = await fetch(`${base}/p/${token}`);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex');
  assert.match(await preview.text(), /Pearl Cafe/);
  assert.equal((await post(`/api/p/${token}/activate`, {})).status, 200);
  assert.equal((await post(`/api/p/${token}/feedback`, { note: 'Change the title' })).status, 200);

  // first run: only the setup code creates the super admin
  assert.equal((await page('/admin')).headers.get('location'), '/admin/setup');
  assert.equal((await form('/admin/setup', { code: 'wrong', name: 'Boss', ...BOSS })).status, 403);
  assert.equal((await form('/admin/setup', { code: 'test-setup-code', name: 'Boss', ...BOSS, password: 'short' })).status, 422);
  const setup = await form('/admin/setup', { code: 'test-setup-code', name: 'Boss', ...BOSS });
  assert.equal(setup.status, 303);
  assert.match(setup.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const boss = session(setup);

  assert.equal((await page('/admin')).headers.get('location'), '/admin/login');
  assert.equal((await form('/admin/login', { ...BOSS, password: 'wrong-password' })).status, 401);
  for (const path of ['/admin', '/admin/leads', '/admin/pipeline', '/admin/leads/new', '/admin/team', '/admin/account']) {
    assert.equal((await page(path, boss)).status, 200, path);
  }
  const detail = await (await page(`/admin/leads/${token}`, boss)).text();
  assert.match(detail, /Change the title/);
  assert.match(detail, /href="https:\/\/example\.com\/menu"/);
  assert.match(await (await page('/admin/leads?q=pearl&status=activation_requested', boss)).text(), /Pearl Cafe/);
  assert.match(await (await page('/admin/export.csv', boss)).text(), /"'=cmd"/);

  assert.equal((await form('/admin/status', { token, status: 'published' }, boss, 'https://evil.example')).status, 403);
  assert.equal((await form('/admin/note', { token, note: 'Called the owner' }, boss)).status, 303);
  const versionOf = async () => (await (await page(`/admin/leads/${token}`, boss)).text()).match(/name="version" value="(\d+)"/)[1];
  const stale = await versionOf();
  assert.equal((await form('/admin/lead', { token, version: stale, status: 'published', follow_up: '2030-01-05', assignee: '1' }, boss)).status, 303);
  // a page opened before that change cannot overwrite it
  assert.match((await form('/admin/lead', { token, version: stale, status: 'lost' }, boss)).headers.get('location'), /ok=conflict/);

  // the same business submitting twice stays one lead
  await post('/api/requests', { name: 'pearl cafe', category: 'cafe', whatsapp: '55123456' });
  const list = await (await page('/admin/leads', boss)).text();
  assert.equal(list.match(/href="\/admin\/leads\/[\w-]{22}"/g).length, 1);
  assert.equal((await form('/admin/leads/new', { name: 'Other', category: 'cafe', whatsapp: '55123456' }, boss)).status, 409);

  // editing validates contact data
  const content = { token, version: await versionOf(), name: 'Pearl Cafe', category: 'cafe', instagram: '', area: 'Doha' };
  assert.equal((await form('/admin/content', { ...content, whatsapp: '12' }, boss)).status, 422);
  assert.match((await form('/admin/content', { ...content, whatsapp: '55999999' }, boss)).headers.get('location'), /ok=saved/);
  assert.match(await (await page(`/admin/leads/${token}`, boss)).text(), /\+97455999999/);

  // payments: validated, recorded once, cancellable
  const pay = { token, amount: '250', months: '1', method: 'Cash', paid_on: '2026-01-31', key: 'test-key-0000000001', note: '' };
  for (const bad of [{ amount: '-5' }, { amount: '2.555' }, { months: '0' }, { paid_on: '2999-01-01' }, { paid_on: '2026-02-30' }]) {
    assert.equal((await form('/admin/payment', { ...pay, ...bad }, boss)).status, 422, JSON.stringify(bad));
  }
  assert.match((await form('/admin/payment', pay, boss)).headers.get('location'), /ok=payment/);
  assert.match((await form('/admin/payment', pay, boss)).headers.get('location'), /ok=duplicate/);
  assert.match(await (await page(`/admin/leads/${token}`, boss)).text(), /Paid until 2026-02-28/);
  assert.equal((await form('/admin/payment/void', { token, id: '1' }, boss)).status, 303);
  assert.match(await (await page(`/admin/leads/${token}`, boss)).text(), /No payment yet/);
  const history = await (await page(`/admin/leads/${token}`, boss)).text();
  assert.match(history, /Called the owner/);
  assert.match(history, /Assigned to Boss/);
  const slug = history.match(/\/s\/(pearl-cafe-[0-9a-f]{6})/)[1];
  assert.equal((await fetch(`${base}/s/${slug}`)).status, 200);

  // agents work leads but cannot delete, export or manage the team
  assert.equal((await form('/admin/team', { name: 'Agent', role: 'agent', ...AGENT }, boss)).status, 303);
  const agent = session(await form('/admin/login', AGENT));
  assert.equal((await page('/admin/leads', agent)).status, 200);
  assert.equal((await page('/admin/team', agent)).status, 403);
  assert.equal((await page('/admin/export.csv', agent)).status, 403);
  assert.equal((await form('/admin/delete', { token, sure: 'on' }, agent)).status, 403);
  assert.equal((await form('/admin/team', { name: 'x', role: 'superadmin', email: 'x@example.test', password: 'test-only-x-pass' }, agent)).status, 403);
  await form('/admin/team/access', { id: '2', active: '0' }, boss);
  assert.equal((await page('/admin/leads', agent)).headers.get('location'), '/admin/login');

  // trash is reversible; a lead with payment records is never destroyed
  await form('/admin/delete', { token }, boss);
  assert.equal((await fetch(`${base}/s/${slug}`)).status, 404);
  assert.match(await (await page('/admin/trash', boss)).text(), /Pearl Cafe/);
  assert.match((await form('/admin/purge', { token, sure: 'on' }, boss)).headers.get('location'), /ok=kept/);
  await form('/admin/restore', { token }, boss);
  assert.equal((await fetch(`${base}/s/${slug}`)).status, 200);

  // backups are real databases and only a super admin reaches them
  assert.equal((await form('/admin/backups', {}, boss)).status, 303);
  const backups = await (await page('/admin/backups', boss)).text();
  const file = backups.match(/mawqi3i-[\w-]+-manual\.db/)[0];
  const download = Buffer.from(await (await page(`/admin/backups/${file}`, boss)).arrayBuffer());
  assert.equal(download.subarray(0, 15).toString(), 'SQLite format 3');
  assert.equal((await page('/admin/backups/..%2Fmawqi3i.db', boss)).status, 404);
  assert.equal((await page('/admin/activity', boss)).status, 200);

  await form('/admin/lead', { token, version: await versionOf(), status: 'cancelled' }, boss);
  assert.equal((await fetch(`${base}/s/${slug}`)).status, 404);
  assert.equal((await fetch(`${base}/p/${token}`)).status, 404);
  await form('/admin/logout', {}, boss);
  assert.equal((await page('/admin', boss)).headers.get('location'), '/admin/login');
});

test('subscription dates', async () => {
  const { addMonths, paidUntil } = await import('../lib/billing.js');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  const pay = (id, paid_on, months = 1) => ({ id, paid_on, months });
  assert.equal(paidUntil([pay(1, '2026-01-31'), pay(2, '2026-02-20')]), '2026-03-31'); // paid early: no drift
  assert.equal(paidUntil([pay(1, '2026-01-10'), pay(2, '2026-05-05')]), '2026-06-05'); // lapsed: restarts
  assert.equal(paidUntil([{ ...pay(1, '2026-01-10'), voided_at: 'x' }]), '');
});

test('an old database is upgraded without losing leads', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { openDb } = await import('../lib/db.js');
  const dir = mkdtempSync(join(tmpdir(), 'mq-old-'));
  const old = new DatabaseSync(join(dir, 'mawqi3i.db'));
  old.exec(`CREATE TABLE requests(token TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL, feedback TEXT NOT NULL DEFAULT '', created TEXT NOT NULL, updated TEXT NOT NULL);
    INSERT INTO requests VALUES('t','s','new','{"name":"Old","whatsapp":"97455000000"}','','2026-01-01','2026-01-01');`);
  old.close();
  const db = openDb(dir);
  assert.equal(db.byPhone('97455000000')[0].data.name, 'Old');
  assert.ok(db.backups().some((b) => b.name.includes('before-upgrade')));
  db.close();
});
