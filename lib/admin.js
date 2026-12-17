// CRM screens. Plain server-rendered HTML; every value from a lead or user is escaped.
import { esc, CATEGORIES, instagramHandle } from './generate.js';
import { STATUSES, LABEL } from './db.js';
import { MIN_PASSWORD } from './auth.js';
import { PRICE, METHODS, qatarDay, paidUntil, billingState } from './billing.js';
import { randomUUID } from 'node:crypto';

export { qatarDay };

const money = (dirhams) => `QAR ${(dirhams / 100).toLocaleString('en', { maximumFractionDigits: 2 })}`;
const BILL = { never: 'No payment yet', overdue: 'Payment overdue', soon: 'Due this week', paid: 'Paid' };
/** Paid-until date for every lead that has payments. */
export function paidByLead(payments) {
  const groups = {};
  for (const p of payments) (groups[p.token] ||= []).push(p);
  return Object.fromEntries(Object.entries(groups).map(([t, list]) => [t, paidUntil(list)]));
}
const when = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Qatar', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const badge = (s) => `<span class="badge s-${s}">${LABEL[s]}</span>`;
const trade = (d) => CATEGORIES[d.category]?.en || 'Other business';
const options = (list, current) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(current ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
const leadLink = (r) => `<a href="/admin/leads/${r.token}" dir="auto">${esc(r.data.name)}</a>`;

/** Only web addresses become links; anything else the customer typed stays plain text. */
const webLink = (v) => {
  const s = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s) ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : esc(v);
};

const doc = (title, body, cls = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · Mawqi3i CRM</title><link rel="icon" href="/assets/icon.png"><link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400;600;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/crm.css"><script src="/crm.js" defer></script></head><body class="${cls}">${body}</body></html>`;

function shell({ user, active, title, actions = '', flash = '', body }) {
  const nav = [['/admin', 'Dashboard'], ['/admin/leads', 'Leads'], ['/admin/pipeline', 'Pipeline'],
    ...(user.role === 'superadmin' ? [['/admin/team', 'Team'], ['/admin/activity', 'Activity'], ['/admin/backups', 'Backups'], ['/admin/trash', 'Trash']] : []), ['/admin/account', 'My account']];
  return doc(title, `<aside class="rail"><a href="/admin"><img src="/assets/logo.png" alt="Mawqi3i" width="1072" height="433"></a>
<nav>${nav.map(([h, l]) => `<a href="${h}"${h === active ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
<div class="who"><b dir="auto">${esc(user.name)}</b><span>${user.role === 'superadmin' ? 'Super admin' : 'Agent'}</span><form method="post" action="/admin/logout"><button class="ghost">Sign out</button></form></div></aside>
<main><header class="top"><h1 dir="auto">${esc(title)}</h1><div>${actions}</div></header>${flash ? `<p class="flash${/not saved|not deleted|already/i.test(flash) ? ' bad' : ''}" role="status">${esc(flash)}</p>` : ''}${body}</main>`);
}

const input = (name, label, extra = '') => `<label>${label}<input name="${name}" ${extra}></label>`;
const newPassword = (name, label) => input(name, `${label} <small>at least ${MIN_PASSWORD} characters</small>`, `type="password" required minlength="${MIN_PASSWORD}" maxlength="200" autocomplete="new-password"`);

export function authPage(kind, error = '', values = {}) {
  const setup = kind === 'setup';
  return doc(setup ? 'Create super admin' : 'Sign in', `<main class="card"><img src="/assets/logo.png" alt="Mawqi3i" width="1072" height="433">
<h1>${setup ? 'Create your super admin' : 'Sign in to the CRM'}</h1>
${setup ? '<p>This happens once. The setup code is shown in the terminal where the server is running.</p>' : ''}
${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/admin/${kind}">
${setup ? input('code', 'Setup code', 'required autocomplete="off"') + input('name', 'Your name', `required maxlength="60" value="${esc(values.name)}" autocomplete="name"`) : ''}
${input('email', 'Email', `type="email" required maxlength="120" value="${esc(values.email)}" autocomplete="username"`)}
${setup ? newPassword('password', 'Password') : input('password', 'Password', 'type="password" required autocomplete="current-password"')}
<button>${setup ? 'Create account' : 'Sign in'}</button></form></main>`, 'auth');
}

export function dashboard({ user, leads, payments, flash }) {
  const count = (s) => leads.filter((r) => r.status === s).length;
  const today = qatarDay();
  const days = [...Array(14)].map((_, i) => qatarDay(Date.now() - (13 - i) * 86400_000));
  const perDay = days.map((d) => leads.filter((r) => qatarDay(r.created) === d).length);
  const max = Math.max(1, ...perDay);
  const week = perDay.slice(-7).reduce((a, b) => a + b, 0);
  const clients = count('published');
  const until = paidByLead(payments);
  const received = payments.filter((x) => x.paid_on.slice(0, 7) === today.slice(0, 7)).reduce((a, x) => a + x.amount, 0);
  const collect = leads.filter((r) => r.status === 'published').map((r) => ({ r, until: until[r.token] || '', state: billingState(until[r.token] || '', today) }))
    .filter((x) => x.state !== 'paid').sort((a, b) => a.until.localeCompare(b.until));
  const rate = leads.length ? Math.round((clients / leads.length) * 100) : 0;
  const due = leads.filter((r) => r.follow_up && r.follow_up <= today && !['cancelled', 'lost'].includes(r.status)).sort((a, b) => a.follow_up.localeCompare(b.follow_up));
  const sources = Object.entries(leads.reduce((m, r) => ({ ...m, [r.source || 'Direct']: (m[r.source || 'Direct'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const tile = (label, value, note, href, hot) => `<a class="tile${hot ? ' hot' : ''}" href="${href}"><span>${label}</span><strong>${value}</strong><small>${note}</small></a>`;

  const chart = `<svg viewBox="0 0 560 160" role="img" aria-label="New leads per day for the last 14 days: ${perDay.join(', ')}">${perDay.map((n, i) => {
    const h = Math.round((n / max) * 110);
    return `<g><title>${days[i]}: ${n}</title><rect x="${i * 40 + 6}" y="${130 - h}" width="28" height="${h || 2}" rx="6" class="${n ? 'bar' : 'bar zero'}"/><text x="${i * 40 + 20}" y="${122 - h}">${n || ''}</text><text x="${i * 40 + 20}" y="150">${Number(days[i].slice(8))}</text></g>`;
  }).join('')}</svg>`;

  return shell({ user, active: '/admin', title: 'Dashboard', flash, actions: '<a class="btn" href="/admin/leads/new">Add lead</a>', body: `
<section class="tiles">
${tile('Waiting for a preview', count('new'), 'New leads not yet contacted', '/admin/leads?status=new', count('new') > 0)}
${tile('Wants to activate', count('activation_requested'), 'Collect payment, then publish', '/admin/leads?status=activation_requested', count('activation_requested') > 0)}
${tile('Active clients', clients, `${rate}% of all leads`, '/admin/leads?status=published')}
${tile('Received this month', money(received), `Expected per month: ${money(clients * PRICE * 100)}`, '/admin/leads?status=published')}
</section>
<div class="cols">
<section class="panel"><h2>New leads, last 14 days</h2><p class="muted">${week} in the last 7 days, ${leads.length} in total</p>${chart}</section>
<section class="panel"><h2>Where leads come from</h2>${sources.length ? `<table>${sources.map(([s, n]) => `<tr><td dir="auto">${esc(s)}</td><td class="num">${n}</td></tr>`).join('')}</table>` : '<p class="muted">No leads yet. Add <code>?utm_source=instagram</code> to the links you share to see them here.</p>'}</section>
<section class="panel"><h2>Payments to collect</h2>${collect.length ? `<table>${collect.slice(0, 10).map((x) => `<tr><td>${leadLink(x.r)}</td><td><span class="badge b-${x.state}">${BILL[x.state]}</span></td><td class="num">${x.until || '—'}</td></tr>`).join('')}</table>` : '<p class="muted">Every active client is paid up.</p>'}</section>
<section class="panel"><h2>Follow-ups due</h2>${due.length ? `<table>${due.slice(0, 8).map((r) => `<tr><td>${leadLink(r)}</td><td>${badge(r.status)}</td><td class="num${r.follow_up < today ? ' late' : ''}">${r.follow_up}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing due. Set a follow-up date on a lead and it shows here.</p>'}</section>
<section class="panel"><h2>Latest leads</h2>${leads.length ? `<table>${leads.slice(0, 8).map((r) => `<tr><td>${leadLink(r)}</td><td>${badge(r.status)}</td><td class="num">${when(r.created)}</td></tr>`).join('')}</table>` : '<p class="muted">No leads yet. They appear here as soon as someone submits the form.</p>'}</section>
</div>` });
}

export function filterLeads(leads, query) {
  const q = String(query.q || '').trim().toLowerCase();
  return leads.filter((r) => (!query.status || r.status === query.status)
    && (!query.category || r.data.category === query.category)
    && (!query.assignee || String(r.assignee ?? 'none') === query.assignee)
    && (!q || `${r.data.name} ${r.data.whatsapp} ${r.data.instagram} ${r.data.area} ${r.source}`.toLowerCase().includes(q)));
}

export function leadsPage({ user, leads, users, payments, query, flash }) {
  const until = paidByLead(payments);
  const found = filterLeads(leads, query);
  const SIZE = 50;
  const pages = Math.max(1, Math.ceil(found.length / SIZE));
  const page = Math.min(pages, Math.max(1, Number(query.page) || 1));
  const names = Object.fromEntries(users.map((u) => [u.id, u.name]));
  const qs = (extra) => `?${new URLSearchParams(Object.entries({ ...query, page: '', ...extra }).filter(([, v]) => v))}`;
  const tabs = [['', 'All', leads.length], ...STATUSES.map((s) => [s, LABEL[s], leads.filter((r) => r.status === s).length])];

  return shell({ user, active: '/admin/leads', title: 'Leads', flash, actions: `${user.role === 'superadmin' ? `<a class="btn ghost" href="/admin/export.csv${qs({})}">Export CSV</a>` : ''}<a class="btn" href="/admin/leads/new">Add lead</a>`, body: `
<nav class="tabs">${tabs.map(([v, l, n]) => `<a href="${qs({ status: v })}"${(query.status || '') === v ? ' aria-current="true"' : ''}>${l} <b>${n}</b></a>`).join('')}</nav>
<form class="filters" method="get"><input type="hidden" name="status" value="${esc(query.status)}">
<input name="q" type="search" value="${esc(query.q)}" placeholder="Search name, number, Instagram, area" aria-label="Search leads">
<select name="category" aria-label="Type of business"><option value="">All types</option>${options(Object.entries(CATEGORIES).map(([k, c]) => [k, c.en]), query.category)}</select>
<select name="assignee" aria-label="Assigned to"><option value="">Anyone</option>${options([['none', 'Unassigned'], ...users.map((u) => [u.id, u.name])], query.assignee)}</select><button>Filter</button></form>
<section class="panel flush">${found.length ? `<table class="list"><thead><tr><th>Business</th><th>WhatsApp</th><th>Status</th><th>Assigned</th><th>Follow-up</th><th>Paid until</th><th>Source</th><th>Received</th></tr></thead><tbody>
${found.slice((page - 1) * SIZE, page * SIZE).map((r) => `<tr><td>${leadLink(r)}<small>${esc(trade(r.data))}</small></td><td><a href="https://wa.me/${esc(r.data.whatsapp)}" target="_blank" rel="noopener"><bdi>+${esc(r.data.whatsapp)}</bdi></a></td><td>${badge(r.status)}</td><td dir="auto">${esc(names[r.assignee] || '—')}</td><td${r.follow_up && r.follow_up <= qatarDay() ? ' class="late"' : ''}>${esc(r.follow_up || '—')}</td><td${r.status === 'published' && billingState(until[r.token] || '') === 'overdue' ? ' class="late"' : ''}>${until[r.token] || '—'}</td><td dir="auto">${esc(r.source || 'Direct')}</td><td>${when(r.created)}</td></tr>`).join('')}
</tbody></table>` : '<p class="muted pad">No leads match.</p>'}</section>
${pages > 1 ? `<p class="pager">${page > 1 ? `<a href="${qs({ page: page - 1 })}">Previous</a>` : ''}<span>Page ${page} of ${pages}</span>${page < pages ? `<a href="${qs({ page: page + 1 })}">Next</a>` : ''}</p>` : ''}` });
}

export function pipeline({ user, leads, flash }) {
  return shell({ user, active: '/admin/pipeline', title: 'Pipeline', flash, body: `<p class="muted">Drag a card to change its status. On a phone, open the lead and pick a status.</p>
<div class="board">${STATUSES.map((s) => {
    const list = leads.filter((r) => r.status === s);
    return `<section class="lane" data-status="${s}"><h2>${LABEL[s]} <b>${list.length}</b></h2>${list.slice(0, 50).map((r) => `<article draggable="true" data-token="${r.token}" data-version="${r.version}">${leadLink(r)}<small>${esc(trade(r.data))}${r.data.area ? ` · <bdi>${esc(r.data.area)}</bdi>` : ''}</small><small>${when(r.created)}</small></article>`).join('')}${list.length > 50 ? `<a href="/admin/leads?status=${s}">See all ${list.length}</a>` : ''}</section>`;
  }).join('')}</div>` });
}

export function newLead({ user, error = '', values = {}, duplicates = [] }) {
  return shell({ user, active: '/admin/leads', title: 'Add lead', body: `${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}
<section class="panel narrow"><p class="muted">For people who contact you by phone, in person or by referral.</p><form method="post" action="/admin/leads/new" class="grid">
${input('name', 'Business name', `required maxlength="60" dir="auto" value="${esc(values.name)}"`)}
<label>Type of business<select name="category" required><option value="">Choose one</option>${options(Object.entries(CATEGORIES).map(([k, c]) => [k, c.en]), values.category)}</select></label>
${input('whatsapp', 'WhatsApp number', `required maxlength="20" inputmode="tel" value="${esc(values.whatsapp)}"`)}
${input('instagram', 'Instagram', `maxlength="100" value="${esc(values.instagram)}"`)}
${input('area', 'Area', `maxlength="80" dir="auto" value="${esc(values.area)}"`)}
${input('source', 'Source', `maxlength="60" value="${esc(values.source)}" placeholder="Referral, walk-in, phone"`)}
${duplicates.length ? `<p class="full flash bad">This WhatsApp number already belongs to ${duplicates.map(leadLink).join(', ')}.</p><label class="check full"><input type="checkbox" name="confirm" value="1"> It is a different business, create it anyway</label>` : ''}
<button class="full">Create lead</button></form></section>` });
}

export const LIMITS = { name: 60, nameAr: 60, area: 80, instagram: 100, phone: 20, inspiration: 200, description: 400, descriptionAr: 400, services: 600, servicesAr: 600 };
const EDITABLE = [['name', 'Name'], ['nameAr', 'Name (Arabic)'], ['area', 'Area'], ['instagram', 'Instagram'], ['phone', 'Phone for customers'], ['inspiration', 'Inspiration link']];
const LONG = [['description', 'Description'], ['descriptionAr', 'Description (Arabic)'], ['services', 'Services, one per line'], ['servicesAr', 'Services (Arabic)']];
export const CONTENT_KEYS = [...EDITABLE, ...LONG].map(([k]) => k);

export function leadPage({ user, lead: r, events, users, payments, twins, base, flash }) {
  if (r.deleted_at) {
    return shell({ user, active: '/admin/trash', title: r.data.name, flash, body: `<section class="panel narrow"><p>This lead is in the trash. Its preview and website are offline.</p></section>` });
  }
  const until = paidUntil(payments);
  const state = billingState(until);
  const d = r.data;
  const url = `${base}/p/${r.token}`;
  const ig = instagramHandle(d.instagram);
  const message = d.ui === 'ar'
    ? `مرحباً! النسخة الأولى من موقع ${d.nameAr || d.name} جاهزة. شاهدها مجاناً هنا: ${url}`
    : `Hello! The first version of the ${d.name} website is ready. See it for free here: ${url}`;
  const info = [
    ['Type', esc(trade(d))],
    ['WhatsApp', `<a href="https://wa.me/${esc(d.whatsapp)}" target="_blank" rel="noopener"><bdi>+${esc(d.whatsapp)}</bdi></a>`],
    ['Instagram', ig ? `<a href="https://instagram.com/${ig}" target="_blank" rel="noopener noreferrer">@${ig}</a>` : '—'],
    ['Inspiration', d.inspiration ? webLink(d.inspiration) : '—'],
    ['Area', esc(d.area || '—')],
    ['Source', esc(r.source || 'Direct')],
    ['Received', when(r.created)],
  ];
  const hidden = `<input type="hidden" name="token" value="${r.token}"><input type="hidden" name="version" value="${r.version}">`;

  return shell({ user, active: '/admin/leads', title: d.name, flash, actions: `
<a class="btn" href="https://wa.me/${esc(d.whatsapp)}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">Send preview on WhatsApp</a>
<a class="btn ghost" href="${esc(url)}" target="_blank">Open preview</a>
${r.status === 'published' ? `<a class="btn ghost" href="/s/${esc(r.slug)}" target="_blank">Live site</a>` : ''}`, body: `
${twins.length ? `<p class="flash bad">Same WhatsApp number as ${twins.map(leadLink).join(', ')}.</p>` : ''}
<div class="detail">
<div>
<section class="panel"><h2>Details ${badge(r.status)}</h2><dl>${info.map(([k, v]) => `<dt>${k}</dt><dd dir="auto">${v}</dd>`).join('')}</dl></section>
${r.feedback ? `<section class="panel"><h2>Changes the customer asked for</h2><pre dir="auto">${esc(r.feedback)}</pre></section>` : ''}
<section class="panel"><details><summary>Edit website content</summary><form method="post" action="/admin/content" class="grid">${hidden}
${input('whatsapp', 'WhatsApp number', `required value="+${esc(d.whatsapp)}" inputmode="tel" maxlength="20"`)}
<label>Type of business<select name="category">${options(Object.entries(CATEGORIES).map(([k, c]) => [k, c.en]), d.category)}</select></label>
${EDITABLE.map(([k, l]) => input(k, l, `value="${esc(d[k])}" dir="auto" maxlength="${LIMITS[k]}"`)).join('')}
${LONG.map(([k, l]) => `<label class="full">${l}<textarea name="${k}" rows="3" dir="auto" maxlength="${LIMITS[k]}">${esc(d[k])}</textarea></label>`).join('')}
<button class="full">Save content</button></form></details></section>
${user.role === 'superadmin' ? `<section class="panel"><details><summary>Move to trash</summary><form method="post" action="/admin/delete">${hidden}<p>The preview and website go offline. You can restore it from the Trash.</p><button class="danger">Move to trash</button></form></details></section>` : ''}
</div>
<div>
<section class="panel"><h2>Follow-up</h2><form method="post" action="/admin/lead" class="grid">${hidden}
<label>Status<select name="status">${options(STATUSES.map((s) => [s, LABEL[s]]), r.status)}</select></label>
<label>Assigned to<select name="assignee"><option value="">Unassigned</option>${options(users.filter((u) => u.active || u.id === r.assignee).map((u) => [u.id, u.name]), r.assignee)}</select></label>
${input('follow_up', 'Follow up on', `type="date" value="${esc(r.follow_up)}"`)}
<button>Save</button></form></section>
<section class="panel"><h2>Payments <span class="badge b-${state}">${until ? `Paid until ${until}` : BILL.never}</span></h2>
<form method="post" action="/admin/payment" class="grid">${hidden}<input type="hidden" name="key" value="${randomUUID()}">
${input('amount', 'Amount (QAR)', `type="number" required min="1" max="100000" step="0.01" value="${PRICE}"`)}
${input('months', 'Months covered', 'type="number" required min="1" max="24" step="1" value="1"')}
<label>Method<select name="method">${options(METHODS.map((m) => [m, m]), METHODS[0])}</select></label>
${input('paid_on', 'Received on', `type="date" required max="${qatarDay()}" value="${qatarDay()}"`)}
<label class="full">Note<input name="note" maxlength="200" dir="auto"></label><button class="full">Record payment</button></form>
${payments.length ? `<table class="pays">${payments.map((x) => `<tr class="${x.voided_at ? 'voided' : ''}"><td>${x.paid_on}<small>${esc(x.method)} · ${x.months} month(s) · ${esc(x.actor)}${x.note ? ` · ${esc(x.note)}` : ''}${x.voided_at ? ` · cancelled by ${esc(x.voided_by)}` : ''}</small></td><td class="num">${money(x.amount)}</td><td class="num">${!x.voided_at && user.role === 'superadmin' ? `<form method="post" action="/admin/payment/void" data-confirm="Cancel this payment?">${hidden}<input type="hidden" name="id" value="${x.id}"><button class="ghost">Cancel</button></form>` : ''}</td></tr>`).join('')}</table>` : ''}</section>
<section class="panel"><h2>Notes and history</h2><form method="post" action="/admin/note">${hidden}<textarea name="note" rows="3" required maxlength="1000" dir="auto" placeholder="Called, asked to see photos…" aria-label="New note"></textarea><button>Add note</button></form>
<ol class="timeline">${events.map((e) => `<li class="k-${e.kind}"><p dir="auto">${esc(e.body)}</p><small>${esc(e.actor)} · ${when(e.created)}</small></li>`).join('')}</ol></section>
</div>
</div>` });
}

export function teamPage({ user, users, flash, error = '' }) {
  return shell({ user, active: '/admin/team', title: 'Team', flash, body: `${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}
<section class="panel flush"><table class="list"><thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th>Access</th><th>Reset password</th></tr></thead><tbody>
${users.map((u) => `<tr><td dir="auto">${esc(u.name)}<small>${esc(u.email)}</small></td><td>${u.role === 'superadmin' ? 'Super admin' : 'Agent'}</td><td>${u.last_login ? when(u.last_login) : 'Never'}</td>
<td>${u.id === user.id ? 'You' : `<form method="post" action="/admin/team/access"><input type="hidden" name="id" value="${u.id}"><input type="hidden" name="active" value="${u.active ? '0' : '1'}"><button class="ghost">${u.active ? 'Disable' : 'Enable'}</button></form>`}</td>
<td>${u.id === user.id ? '<a href="/admin/account">My account</a>' : `<form method="post" action="/admin/team/password" class="inline"><input type="hidden" name="id" value="${u.id}"><input type="password" name="password" required minlength="${MIN_PASSWORD}" autocomplete="new-password" aria-label="New password for ${esc(u.name)}" placeholder="New password"><button class="ghost">Set</button></form>`}</td></tr>`).join('')}
</tbody></table></section>
<section class="panel narrow"><h2>Add someone</h2><p class="muted">Agents work on leads. Only a super admin can delete, export or manage the team.</p><form method="post" action="/admin/team" class="grid">
${input('name', 'Name', 'required maxlength="60"')}${input('email', 'Email', 'type="email" required maxlength="120"')}
<label>Role<select name="role"><option value="agent">Agent</option><option value="superadmin">Super admin</option></select></label>
${newPassword('password', 'Password')}<button class="full">Add to team</button></form></section>` });
}

export function accountPage({ user, flash, error = '' }) {
  return shell({ user, active: '/admin/account', title: 'My account', flash, body: `${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}
<section class="panel narrow"><h2>Change password</h2><p class="muted">Signed in as ${esc(user.email)}. Changing it signs you out everywhere else.</p><form method="post" action="/admin/account">
${input('current', 'Current password', 'type="password" required autocomplete="current-password"')}${newPassword('password', 'New password')}<button>Change password</button></form></section>` });
}

export function activityPage({ user, events }) {
  return shell({ user, active: '/admin/activity', title: 'Activity', body: `<section class="panel flush">${events.length ? `<table class="list"><thead><tr><th>When</th><th>Who</th><th>Lead</th><th>What happened</th></tr></thead><tbody>${events.map((e) => `<tr><td>${when(e.created)}</td><td dir="auto">${esc(e.actor)}</td><td>${e.lead ? `<a href="/admin/leads/${e.token}" dir="auto">${esc(e.lead)}</a>` : '—'}</td><td class="wrap" dir="auto">${esc(e.body)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted pad">Nothing yet.</p>'}</section>` });
}

export function backupsPage({ user, backups, flash }) {
  return shell({ user, active: '/admin/backups', title: 'Backups', flash, actions: '<form method="post" action="/admin/backups"><button>Back up now</button></form>', body: `
<p class="muted">A copy of the database is made every day the system is used. Download one now and then and keep it on another device. It contains your customers' numbers, so keep it private.</p>
<section class="panel flush">${backups.length ? `<table class="list"><thead><tr><th>Made</th><th>File</th><th>Size</th><th></th></tr></thead><tbody>${backups.map((b) => `<tr><td>${when(b.time)}</td><td>${esc(b.name)}</td><td>${b.size ? `${Math.ceil(b.size / 1024)} KB` : '—'}</td><td><a href="/admin/backups/${esc(b.name)}">Download</a></td></tr>`).join('')}</tbody></table>` : '<p class="muted pad">No backups yet.</p>'}</section>` });
}

export function trashPage({ user, leads, flash }) {
  return shell({ user, active: '/admin/trash', title: 'Trash', flash, body: `<section class="panel flush">${leads.length ? `<table class="list"><thead><tr><th>Business</th><th>Deleted</th><th>Restore</th><th>Delete for good</th></tr></thead><tbody>${leads.map((r) => `<tr><td dir="auto">${esc(r.data.name)}<small>+${esc(r.data.whatsapp)}</small></td><td>${when(r.deleted_at)}</td>
<td><form method="post" action="/admin/restore"><input type="hidden" name="token" value="${r.token}"><button class="ghost">Restore</button></form></td>
<td><form method="post" action="/admin/purge" class="inline"><input type="hidden" name="token" value="${r.token}"><label class="check"><input type="checkbox" name="sure" required> Sure</label><button class="danger">Delete</button></form></td></tr>`).join('')}</tbody></table>` : '<p class="muted pad">The trash is empty.</p>'}</section>` });
}
