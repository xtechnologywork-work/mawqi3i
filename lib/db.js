import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { qatarDay } from './billing.js';

export const STATUSES = ['new', 'sent', 'activation_requested', 'published', 'cancelled', 'lost'];
export const LABEL = { new: 'New', sent: 'Preview sent', activation_requested: 'Wants to activate', published: 'Active client', cancelled: 'Cancelled', lost: 'Not interested' };
export const BACKUP_NAME = /^mawqi3i-[\w-]+\.db$/;
const KEEP_BACKUPS = 30;
const VERSION = 2;

export function openDb(dir, { journal = 'WAL' } = {}) {
  const backupDir = join(dir, 'backups');
  mkdirSync(backupDir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'mawqi3i.db'));
  db.exec(`PRAGMA journal_mode=${journal}; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;`);
  const health = db.prepare('PRAGMA quick_check').get().quick_check;
  if (health !== 'ok') throw new Error(`The database is damaged (${health}). Restore a file from ${backupDir}.`);

  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const now = () => new Date().toISOString();
  /** All or nothing: a crash halfway never leaves half a change. */
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  function backup(label) {
    const stamp = now().replace(/[:.]/g, '-').slice(0, 23);
    const name = `mawqi3i-${stamp}-${label}.db`;
    db.exec(`VACUUM INTO '${join(backupDir, name).replace(/'/g, "''")}'`);
    // Only rotate routine copies; copies taken before an upgrade are kept.
    readdirSync(backupDir).filter((f) => /-(daily|manual)\.db$/.test(f)).sort().slice(0, -KEEP_BACKUPS)
      .forEach((f) => unlinkSync(join(backupDir, f)));
    return name;
  }

  /* ---------- schema ---------- */
  db.exec(`
    CREATE TABLE IF NOT EXISTS requests(
      token TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
      data TEXT NOT NULL, feedback TEXT NOT NULL DEFAULT '', created TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, token TEXT NOT NULL, actor TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_token ON events(token);
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
      password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL, last_login TEXT);
    CREATE TABLE IF NOT EXISTS attempts(key TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);`);

  const from = get('PRAGMA user_version').user_version;
  if (from < VERSION) {
    const columns = all('PRAGMA table_info(requests)').map((c) => c.name);
    if (get('SELECT COUNT(*) n FROM requests').n) backup('before-upgrade');
    tx(() => {
      for (const [name, type] of [['assignee', 'INTEGER'], ['follow_up', 'TEXT'], ['source', "TEXT NOT NULL DEFAULT ''"],
        ['deleted_at', 'TEXT'], ['version', 'INTEGER NOT NULL DEFAULT 1'], ['whatsapp', "TEXT NOT NULL DEFAULT ''"]]) {
        if (!columns.includes(name)) db.exec(`ALTER TABLE requests ADD COLUMN ${name} ${type}`);
      }
      db.exec(`UPDATE requests SET whatsapp = COALESCE(json_extract(data, '$.whatsapp'), '');
        CREATE INDEX IF NOT EXISTS requests_whatsapp ON requests(whatsapp);
        CREATE TABLE IF NOT EXISTS payments(
          id INTEGER PRIMARY KEY, token TEXT NOT NULL REFERENCES requests(token),
          amount INTEGER NOT NULL CHECK(amount > 0), months INTEGER NOT NULL CHECK(months BETWEEN 1 AND 24),
          method TEXT NOT NULL, paid_on TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
          request_key TEXT NOT NULL UNIQUE, actor TEXT NOT NULL, created TEXT NOT NULL,
          voided_at TEXT, voided_by TEXT);
        CREATE INDEX IF NOT EXISTS payments_token ON payments(token);
        PRAGMA user_version = ${VERSION};`);
    });
  }

  const row = (r) => r && { ...r, data: JSON.parse(r.data) };
  const USER = 'id,email,name,role,active,created,last_login';
  const log = (token, actor, kind, body) => run('INSERT INTO events(token,actor,kind,body,created) VALUES(?,?,?,?,?)', token, actor, kind, body, now());

  return {
    /* ---------- leads ---------- */
    create(data, source = '', actor = 'Website form') {
      const token = randomBytes(16).toString('base64url');
      const base = data.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'site';
      const slug = `${base}-${randomBytes(3).toString('hex')}`;
      tx(() => {
        run('INSERT INTO requests(token,slug,status,data,source,whatsapp,created,updated) VALUES(?,?,?,?,?,?,?,?)',
          token, slug, 'new', JSON.stringify(data), source, data.whatsapp, now(), now());
        log(token, actor, 'created', 'Lead created');
      });
      return { token, slug };
    },
    /** Includes leads in the trash: callers check deleted_at. */
    byToken: (t) => row(get('SELECT * FROM requests WHERE token=?', t)),
    bySlug: (s) => row(get('SELECT * FROM requests WHERE slug=?', s)),
    all: () => all('SELECT * FROM requests WHERE deleted_at IS NULL ORDER BY created DESC').map(row),
    trashed: () => all('SELECT * FROM requests WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').map(row),
    byPhone: (phone) => all('SELECT * FROM requests WHERE whatsapp=? AND deleted_at IS NULL ORDER BY created DESC', phone).map(row),
    /**
     * Saves fields and history together. When `expected` is given, the save is
     * refused (false) if someone else changed the lead since the page was opened.
     */
    update(token, fields, history = [], expected) {
      return tx(() => {
        const cur = this.byToken(token);
        if (!cur || (expected !== undefined && cur.version !== expected)) return false;
        const n = { ...cur, ...fields };
        if (!STATUSES.includes(n.status)) throw new Error(`Unknown status: ${n.status}`);
        run('UPDATE requests SET status=?, data=?, feedback=?, assignee=?, follow_up=?, whatsapp=?, updated=?, version=version+1 WHERE token=?',
          n.status, JSON.stringify(n.data), n.feedback, n.assignee ?? null, n.follow_up || null, n.data.whatsapp || '', now(), token);
        history.forEach(([actor, kind, body]) => log(token, actor, kind, body));
        return true;
      });
    },
    trash(token, actor) {
      tx(() => {
        run('UPDATE requests SET deleted_at=?, version=version+1 WHERE token=?', now(), token);
        log(token, actor, 'delete', 'Moved to trash');
      });
    },
    restore(token, actor) {
      tx(() => {
        run('UPDATE requests SET deleted_at=NULL, version=version+1 WHERE token=?', token);
        log(token, actor, 'restore', 'Restored from trash');
      });
    },
    /** Permanent. Refused for leads with payment records, which must stay for the accounts. */
    purge(token) {
      return tx(() => {
        if (get('SELECT COUNT(*) n FROM payments WHERE token=?', token).n) return false;
        run('DELETE FROM events WHERE token=?', token);
        run('DELETE FROM requests WHERE token=? AND deleted_at IS NOT NULL', token);
        return true;
      });
    },

    /* ---------- payments (amounts are stored in dirhams: QAR × 100) ---------- */
    payments: (t) => all('SELECT * FROM payments WHERE token=? ORDER BY paid_on DESC, id DESC', t),
    allPayments: () => all('SELECT * FROM payments WHERE voided_at IS NULL'),
    /** Returns false when the same form was already saved (double click, page reload). */
    addPayment(p) {
      return tx(() => {
        const saved = run('INSERT OR IGNORE INTO payments(token,amount,months,method,paid_on,note,request_key,actor,created) VALUES(?,?,?,?,?,?,?,?,?)',
          p.token, p.amount, p.months, p.method, p.paid_on, p.note, p.key, p.actor, now()).changes;
        if (saved) log(p.token, p.actor, 'payment', `Payment recorded: QAR ${p.amount / 100}, ${p.months} month(s), ${p.method}, ${p.paid_on}`);
        return Boolean(saved);
      });
    },
    voidPayment(token, id, actor) {
      return tx(() => {
        const p = get('SELECT * FROM payments WHERE id=? AND token=? AND voided_at IS NULL', id, token);
        if (!p) return false;
        run('UPDATE payments SET voided_at=?, voided_by=? WHERE id=?', now(), actor, id);
        log(token, actor, 'payment', `Payment cancelled: QAR ${p.amount / 100}, ${p.paid_on}`);
        return true;
      });
    },

    /* ---------- history ---------- */
    log,
    events: (t) => all('SELECT * FROM events WHERE token=? ORDER BY id DESC LIMIT 200', t),
    activity: () => all(`SELECT e.*, json_extract(r.data, '$.name') AS lead FROM events e LEFT JOIN requests r ON r.token=e.token ORDER BY e.id DESC LIMIT 200`),

    /* ---------- backups ---------- */
    backup,
    backups: () => readdirSync(backupDir).filter((f) => BACKUP_NAME.test(f))
      .map((name) => ({ name, size: statSync(join(backupDir, name)).size, time: statSync(join(backupDir, name)).mtime.toISOString() }))
      .sort((a, b) => b.time.localeCompare(a.time)),
    readBackup: (name) => (BACKUP_NAME.test(name) && readdirSync(backupDir).includes(name) ? readFileSync(join(backupDir, name)) : null),
    dailyBackup() {
      const today = qatarDay();
      const done = this.backups().some((b) => b.name.endsWith('-daily.db') && qatarDay(b.time) === today);
      if (!done) backup('daily');
    },

    /* ---------- abuse limits ---------- */
    recentHits: (key, ms) => get('SELECT COUNT(*) n FROM attempts WHERE key=? AND at>?', key, Date.now() - ms).n,
    hit(key) {
      run('DELETE FROM attempts WHERE at<?', Date.now() - 3_600_000);
      run('INSERT INTO attempts(key,at) VALUES(?,?)', key, Date.now());
    },
    /** Rows written through this connection; tells serverless hosting whether to save. */
    changes: () => get('SELECT total_changes() n').n,

    /* ---------- users and sessions ---------- */
    userCount: () => get('SELECT COUNT(*) n FROM users').n,
    users: () => all(`SELECT ${USER} FROM users ORDER BY id`),
    user: (id) => get(`SELECT ${USER} FROM users WHERE id=?`, id),
    login: (email) => get('SELECT * FROM users WHERE email=?', email),
    passwordOf: (id) => get('SELECT password FROM users WHERE id=?', id)?.password,
    addUser: (u) => Number(run('INSERT INTO users(email,name,role,password,created) VALUES(?,?,?,?,?)', u.email, u.name, u.role, u.password, now()).lastInsertRowid),
    setPassword: (id, password) => tx(() => {
      run('UPDATE users SET password=? WHERE id=?', password, id);
      run('DELETE FROM sessions WHERE user_id=?', id);
    }),
    setActive: (id, active) => tx(() => {
      run('UPDATE users SET active=? WHERE id=?', active ? 1 : 0, id);
      if (!active) run('DELETE FROM sessions WHERE user_id=?', id);
    }),
    addSession(id, userId, expires) {
      run('DELETE FROM sessions WHERE expires<?', Date.now());
      run('INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)', id, userId, expires);
      run('UPDATE users SET last_login=? WHERE id=?', now(), userId);
    },
    sessionUser: (id) => get('SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires>? AND u.active=1', id, Date.now()),
    endSession: (id) => run('DELETE FROM sessions WHERE id=?', id),
    close: () => db.close(),
  };
}
