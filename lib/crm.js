// Every /admin route: sign-in, permissions, then actions.
import { randomBytes } from 'node:crypto';
import { METHODS, isDay, qatarDay } from './billing.js';
import { STATUSES, LABEL } from './db.js';
import { CATEGORIES, instagramHandle } from './generate.js';
import * as ui from './admin.js';
import { hashPassword, checkPassword, sha, sameSecret, cookie, readCookie, SESSION_DAYS, MIN_PASSWORD } from './auth.js';

const FLASH = { conflict: 'Not saved: someone else changed this lead. Check it and try again.', duplicate: 'That payment was already recorded.', payment: 'Payment recorded.', voided: 'Payment cancelled.', restored: 'Lead restored.', backup: 'Backup made.', kept: 'Not deleted: this lead has payment records, so it stays in the trash.', saved: 'Saved.', created: 'Lead created.', deleted: 'Lead deleted.', trashed: 'Moved to the trash.', added: 'Team member added.', password: 'Password changed.', access: 'Access updated.' };
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets running it as a formula
  return `"${s.replace(/"/g, '""')}"`;
};

export function createCrm({ db, base, send, redirect, body, clean, validate, clientIp, setupCode }) {
  const secure = base.startsWith('https://');
  const recent = (key) => db.recentHits(key, 900_000);
  const fail = (key) => db.hit(key);

  const page = (res, html, status = 200) => send(res, status, html, undefined, { 'Cache-Control': 'no-store' });
  const deny = (res, status, text) => send(res, status, text, 'text/plain; charset=utf-8');

  function signIn(res, userId) {
    const value = randomBytes(32).toString('base64url');
    db.addSession(sha(value), userId, Date.now() + SESSION_DAYS * 86400_000);
    res.setHeader('Set-Cookie', cookie(value, secure));
  }

  function newUser(f) {
    const u = { name: clean(f.name, 60), email: clean(f.email, 120).toLowerCase(), password: String(f.password || '') };
    if (!u.name || !/^\S+@\S+\.\S+$/.test(u.email)) return { u, error: 'Enter a name and a valid email.' };
    if (u.password.length < MIN_PASSWORD || u.password.length > 200) return { u, error: `The password needs at least ${MIN_PASSWORD} characters.` };
    if (db.login(u.email)) return { u, error: 'That email already has an account.' };
    return { u };
  }

  return async function crm(req, res, url) {
    const path = url.pathname.replace(/\/$/, '') || '/';
    const post = req.method === 'POST';
    if (!post && req.method !== 'GET' && req.method !== 'HEAD') return deny(res, 405, 'Method not allowed.');

    // Same-origin only for anything that changes data.
    let f = {};
    if (post) {
      let host = '';
      try { host = new URL(req.headers.origin).host; } catch { /* missing or "null" */ }
      if (!host || host !== req.headers.host) return deny(res, 403, 'Forbidden');
      f = Object.fromEntries(new URLSearchParams(await body(req)));
    }

    if (db.userCount() === 0) {
      if (path !== '/admin/setup') return redirect(res, '/admin/setup');
      if (!post) return page(res, ui.authPage('setup'));
      const key = `setup:${clientIp(req)}`;
      if (recent(key) >= 10) return page(res, ui.authPage('setup', 'Too many attempts. Try again in 15 minutes.', f), 429);
      if (!sameSecret(String(f.code || '').trim(), setupCode)) {
        fail(key);
        return page(res, ui.authPage('setup', 'That setup code is not right.', f), 403);
      }
      const { u, error } = newUser(f);
      if (error) return page(res, ui.authPage('setup', error, u), 422);
      signIn(res, db.addUser({ ...u, role: 'superadmin', password: hashPassword(u.password) }));
      return redirect(res, '/admin');
    }

    const session = readCookie(req);
    const user = session ? db.sessionUser(sha(session)) : null;

    if (path === '/admin/login') {
      if (!post) return user ? redirect(res, '/admin') : page(res, ui.authPage('login'));
      const email = clean(f.email, 120).toLowerCase();
      const keys = [`ip:${clientIp(req)}`, `mail:${email}`];
      if (keys.some((k) => recent(k) >= 8)) return page(res, ui.authPage('login', 'Too many attempts. Try again in 15 minutes.', { email }), 429);
      const found = db.login(email);
      const ok = checkPassword(String(f.password || '').slice(0, 200), found?.password) && found.active;
      if (!ok) {
        keys.forEach(fail);
        return page(res, ui.authPage('login', 'Wrong email or password.', { email }), 401);
      }
      signIn(res, found.id);
      return redirect(res, '/admin');
    }
    if (!user) return redirect(res, '/admin/login');

    if (path === '/admin/logout' && post) {
      db.endSession(sha(session));
      res.setHeader('Set-Cookie', cookie('', secure, 0));
      return redirect(res, '/admin/login');
    }

    const boss = user.role === 'superadmin';
    const query = Object.fromEntries(url.searchParams);
    const flash = FLASH[query.ok] || '';
    const view = (fn, extra = {}, status) => page(res, fn({ user, flash, base, ...extra }), status);

    if (!post) {
      if (path === '/admin') return view(ui.dashboard, { leads: db.all(), payments: db.allPayments() });
      if (path === '/admin/leads') return view(ui.leadsPage, { leads: db.all(), users: db.users(), payments: db.allPayments(), query });
      if (path === '/admin/pipeline') return view(ui.pipeline, { leads: db.all() });
      if (path === '/admin/leads/new') return view(ui.newLead);
      if (path === '/admin/account') return view(ui.accountPage);
      if (path === '/admin/team') return boss ? view(ui.teamPage, { users: db.users() }) : deny(res, 403, 'Only a super admin can manage the team.');
      if (['/admin/activity', '/admin/backups', '/admin/trash'].includes(path) || path.startsWith('/admin/backups/')) {
        if (!boss) return deny(res, 403, 'Only a super admin can open this.');
        if (path === '/admin/activity') return view(ui.activityPage, { events: db.activity() });
        if (path === '/admin/backups') return view(ui.backupsPage, { backups: await db.backups() });
        if (path === '/admin/trash') return view(ui.trashPage, { leads: db.trashed() });
        const name = path.slice('/admin/backups/'.length);
        const file = await db.readBackup(name);
        if (!file) return deny(res, 404, 'No such backup.');
        db.log('', user.name, 'export', `Downloaded backup ${name}`);
        return send(res, 200, file, 'application/octet-stream', { 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
      }
      if (path === '/admin/export.csv') {
        if (!boss) return deny(res, 403, 'Only a super admin can export.');
        const head = ['Received', 'Business', 'Type', 'WhatsApp', 'Instagram', 'Inspiration', 'Area', 'Status', 'Source', 'Follow-up', 'Preview', 'Paid until', 'Total received (QAR)'];
        const payments = db.allPayments();
        const until = ui.paidByLead(payments);
        const total = (t) => payments.filter((x) => x.token === t).reduce((a, x) => a + x.amount, 0) / 100;
        const rows = ui.filterLeads(db.all(), query).map((r) => [r.created, r.data.name, CATEGORIES[r.data.category]?.en, r.data.whatsapp, r.data.instagram, r.data.inspiration, r.data.area, LABEL[r.status], r.source, r.follow_up, `${base}/p/${r.token}`, until[r.token], total(r.token)]);
        db.log('', user.name, 'export', `Exported ${rows.length} leads to CSV`);
        return send(res, 200, `﻿${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}`, 'text/csv; charset=utf-8',
          { 'Content-Disposition': `attachment; filename="mawqi3i-leads-${ui.qatarDay()}.csv"`, 'Cache-Control': 'no-store' });
      }
      const m = path.match(/^\/admin\/leads\/([\w-]{22})$/);
      const lead = m && db.byToken(m[1]);
      if (lead) return view(ui.leadPage, { lead, events: db.events(lead.token), users: db.users(), payments: db.payments(lead.token), twins: db.byPhone(lead.data.whatsapp).filter((r) => r.token !== lead.token) });
      return deny(res, 404, 'Page not found.');
    }

    if (path === '/admin/account') {
      const key = `pw:${user.id}`;
      if (recent(key) >= 8) return view(ui.accountPage, { error: 'Too many attempts. Try again in 15 minutes.' }, 429);
      if (!checkPassword(String(f.current || '').slice(0, 200), db.passwordOf(user.id))) {
        fail(key);
        return view(ui.accountPage, { error: 'Your current password is not right.' }, 403);
      }
      const next = String(f.password || '');
      if (next.length < MIN_PASSWORD || next.length > 200) return view(ui.accountPage, { error: `The password needs at least ${MIN_PASSWORD} characters.` }, 422);
      db.setPassword(user.id, hashPassword(next));
      signIn(res, user.id);
      return redirect(res, '/admin/account?ok=password');
    }

    if (path.startsWith('/admin/team')) {
      if (!boss) return deny(res, 403, 'Only a super admin can manage the team.');
      const problem = (error) => view(ui.teamPage, { users: db.users(), error }, 422);
      if (path === '/admin/team') {
        const { u, error } = newUser(f);
        if (error) return problem(error);
        db.addUser({ ...u, role: f.role === 'superadmin' ? 'superadmin' : 'agent', password: hashPassword(u.password) });
        db.log('', user.name, 'team', `Added ${u.name} (${f.role === 'superadmin' ? 'super admin' : 'agent'})`);
        return redirect(res, '/admin/team?ok=added');
      }
      const target = db.user(Number(f.id));
      // Nobody can lock themselves out, so at least one super admin always remains.
      if (!target || target.id === user.id) return problem('Choose another team member.');
      if (path === '/admin/team/access') {
        db.setActive(target.id, f.active === '1');
        db.log('', user.name, 'team', `${f.active === '1' ? 'Enabled' : 'Disabled'} ${target.name}`);
        return redirect(res, '/admin/team?ok=access');
      }
      if (path === '/admin/team/password') {
        const next = String(f.password || '');
        if (next.length < MIN_PASSWORD || next.length > 200) return problem(`The password needs at least ${MIN_PASSWORD} characters.`);
        db.setPassword(target.id, hashPassword(next));
        db.log('', user.name, 'team', `Reset the password of ${target.name}`);
        return redirect(res, '/admin/team?ok=password');
      }
      return deny(res, 404, 'Page not found.');
    }

    if (path === '/admin/backups') {
      if (!boss) return deny(res, 403, 'Only a super admin can back up.');
      db.log('', user.name, 'backup', `Made backup ${await db.backup('manual')}`);
      return redirect(res, '/admin/backups?ok=backup');
    }

    if (path === '/admin/leads/new') {
      const { data, errors } = validate(f);
      if (errors.length) return view(ui.newLead, { error: 'Enter the business name, type and a valid WhatsApp number.', values: f }, 422);
      const duplicates = db.byPhone(data.whatsapp);
      if (duplicates.length && f.confirm !== '1') return view(ui.newLead, { values: f, duplicates }, 409);
      const { token } = db.create(data, clean(f.source, 60) || 'Added by team', user.name);
      return redirect(res, `/admin/leads/${token}?ok=created`);
    }

    const lead = db.byToken(f.token || '');
    if (!lead) return deny(res, 404, 'Lead not found.');
    const go = (ok) => redirect(res, `/admin/leads/${lead.token}?ok=${ok}`);
    const by = (kind, text) => [user.name, kind, text];
    const version = Number(f.version);

    if (path === '/admin/restore' || path === '/admin/purge') {
      if (!boss) return deny(res, 403, 'Only a super admin can manage the trash.');
      if (!lead.deleted_at) return redirect(res, '/admin/trash');
      if (path === '/admin/restore') {
        db.restore(lead.token, user.name);
        return go('restored');
      }
      if (!f.sure) return redirect(res, '/admin/trash');
      if (!db.purge(lead.token)) return redirect(res, '/admin/trash?ok=kept');
      db.log('', user.name, 'delete', `Permanently deleted ${lead.data.name}`);
      return redirect(res, '/admin/trash?ok=deleted');
    }
    if (lead.deleted_at) return deny(res, 409, 'This lead is in the trash. Restore it first.');

    if (path === '/admin/status') { // from the pipeline board
      if (!STATUSES.includes(f.status)) return deny(res, 422, 'Unknown status.');
      if (f.status === lead.status) return redirect(res, '/admin/pipeline');
      const ok = db.update(lead.token, { status: f.status }, [by('status', `Status: ${LABEL[lead.status]} → ${LABEL[f.status]}`)], version);
      return redirect(res, `/admin/pipeline?ok=${ok ? 'saved' : 'conflict'}`);
    }
    if (path === '/admin/lead') {
      const status = STATUSES.includes(f.status) ? f.status : lead.status;
      const owner = f.assignee ? db.user(Number(f.assignee)) : null;
      const followUp = isDay(f.follow_up || '') ? f.follow_up : '';
      const history = [];
      if (status !== lead.status) history.push(by('status', `Status: ${LABEL[lead.status]} → ${LABEL[status]}`));
      if ((owner?.id ?? null) !== lead.assignee) history.push(by('assign', owner ? `Assigned to ${owner.name}` : 'Unassigned'));
      if (followUp !== (lead.follow_up || '')) history.push(by('follow', followUp ? `Follow-up set for ${followUp}` : 'Follow-up cleared'));
      return go(db.update(lead.token, { status, assignee: owner?.id ?? null, follow_up: followUp }, history, version) ? 'saved' : 'conflict');
    }
    if (path === '/admin/note') {
      const note = clean(f.note, 1000);
      if (note) db.log(lead.token, user.name, 'note', note);
      return go('saved');
    }
    if (path === '/admin/content') {
      const data = { ...lead.data };
      for (const k of ui.CONTENT_KEYS) if (k in f) data[k] = clean(f[k], ui.LIMITS[k]);
      const checked = validate({ name: data.name, category: f.category || data.category, whatsapp: f.whatsapp || `+${data.whatsapp}` });
      const badInstagram = data.instagram && !instagramHandle(data.instagram);
      if (checked.errors.length || badInstagram) {
        return deny(res, 422, `Not saved. Check: ${[...checked.errors, ...(badInstagram ? ['instagram'] : [])].join(', ')}. Go back and correct it.`);
      }
      Object.assign(data, { category: checked.data.category, whatsapp: checked.data.whatsapp, instagram: instagramHandle(data.instagram) });
      const changed = [...ui.CONTENT_KEYS, 'category', 'whatsapp'].filter((k) => (data[k] || '') !== (lead.data[k] || ''));
      if (!changed.length) return go('saved');
      return go(db.update(lead.token, { data }, [by('edit', `Changed: ${changed.join(', ')}`)], version) ? 'saved' : 'conflict');
    }
    if (path === '/admin/payment') {
      const amount = Math.round(Number(f.amount) * 100);
      const months = Number(f.months);
      const valid = /^\d+(\.\d{1,2})?$/.test(f.amount || '') && amount >= 100 && amount <= 10_000_000
        && Number.isInteger(months) && months >= 1 && months <= 24 && METHODS.includes(f.method)
        && isDay(f.paid_on || '') && f.paid_on <= qatarDay() && f.paid_on >= '2020-01-01' && /^[\w-]{16,64}$/.test(f.key || '');
      if (!valid) return deny(res, 422, 'Not saved. Check the amount, months and date, then try again.');
      const saved = db.addPayment({ token: lead.token, amount, months, method: f.method, paid_on: f.paid_on, note: clean(f.note, 200), key: f.key, actor: user.name });
      return go(saved ? 'payment' : 'duplicate');
    }
    if (path === '/admin/payment/void') {
      if (!boss) return deny(res, 403, 'Only a super admin can cancel a payment.');
      return go(db.voidPayment(lead.token, Number(f.id), user.name) ? 'voided' : 'saved');
    }
    if (path === '/admin/delete') {
      if (!boss) return deny(res, 403, 'Only a super admin can delete.');
      db.trash(lead.token, user.name);
      return redirect(res, '/admin/leads?ok=trashed');
    }
    return deny(res, 404, 'Page not found.');
  };
}
