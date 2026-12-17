// Request handling shared by the local server (server.js) and Netlify (lib/netlify.js).
import { renderSite, CATEGORIES, instagramHandle, siteLanguage, esc } from './generate.js';
import { landingPage, privacyPage } from './landing.js';
import { createCrm } from './crm.js';

/** Accepts local Qatari numbers (8 digits) and international ones with + or 00. */
export function normalizePhone(value) {
  let s = String(value ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  const digits = s.replace(/\D/g, '');
  if (!s.startsWith('+') && digits.length === 8) return `974${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

export const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);

export function validate(input) {
  const data = {
    name: clean(input.name, 60),
    category: Object.hasOwn(CATEGORIES, input.category) ? input.category : '',
    whatsapp: normalizePhone(input.whatsapp),
    phone: clean(input.phone, 20),
    area: clean(input.area, 80),
    instagram: instagramHandle(input.instagram),
    inspiration: clean(input.inspiration, 200),
    services: clean(input.services, 600),
    description: clean(input.description, 400),
    language: ['en', 'ar', 'both'].includes(input.language) ? input.language : 'both',
    ui: input.ui === 'ar' ? 'ar' : 'en',
    nameAr: '', descriptionAr: '', servicesAr: '',
  };
  const errors = ['name', 'category', 'whatsapp'].filter((k) => !data[k]);
  return { data, errors };
}

const CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline' 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'";
// The home page alone may talk to Meta, and only when a pixel is configured.
const PIXEL_CSP = CSP.replace("script-src 'self'", "script-src 'self' https://connect.facebook.net").replace("img-src 'self' data:", "img-src 'self' data: https://www.facebook.com").replace("connect-src 'self'", "connect-src 'self' https://www.facebook.com https://connect.facebook.net");

function send(res, status, body, type = 'text/html; charset=utf-8', headers = {}) {
  res.writeHead(status, {
    'Content-Type': type, 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin', ...headers,
  });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json');
const redirect = (res, to) => { res.writeHead(303, { Location: to }); res.end(); };

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 20_000) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function previewBar(r, lang, whatsapp) {
  const ar = lang === 'ar';
  const t = ar
    ? { note: 'معاينة خاصة ومجانية', price: '250 ر.ق شهرياً، ألغِ متى شئت', go: 'فعّل موقعي', change: 'اطلب تعديلات', what: 'ما الذي تريد تغييره؟', send: 'أرسل', done: 'تم استلام طلب التفعيل. سنتواصل معك على واتساب.', sent: 'وصلتنا ملاحظاتك.', fail: 'تعذر الإرسال. حاول مرة أخرى.', wa: 'أكمل على واتساب' }
    : { note: 'Your free private preview', price: 'QAR 250 a month, cancel anytime', go: 'Activate my website', change: 'Request changes', what: 'What should we change?', send: 'Send', done: 'Activation request received. We will message you on WhatsApp.', sent: 'We have your notes.', fail: 'That did not send. Please try again.', wa: 'Continue on WhatsApp' };
  const wa = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(`${ar ? 'أريد تفعيل موقع' : 'I want to activate the website for'} ${r.data.name} (${r.slug})`)}` : '';
  return `<aside class="mq" data-token="${r.token}" data-done="${esc(t.done)}" data-sent="${esc(t.sent)}" data-fail="${esc(t.fail)}" data-wa="${esc(wa)}" data-walabel="${t.wa}">
<p><b>${t.note}</b><span>${t.price}</span></p><button type="button" data-open>${t.change}</button><button type="button" data-activate>${t.go}</button>
<form hidden><label for="mq-note">${t.what}</label><textarea id="mq-note" rows="3" maxlength="1000" required></textarea><button>${t.send}</button></form><output aria-live="polite"></output></aside>`;
}

const BAR_CSS = `<meta name="robots" content="noindex,nofollow"><style>.mq{position:fixed;z-index:9;inset-inline:12px;bottom:12px;max-width:760px;margin:auto;background:#fff8d4;color:#171210;border-radius:24px;padding:14px 18px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;box-shadow:0 12px 40px rgb(0 0 0/.3)}
.mq p{flex:1 1 220px;margin:0;line-height:1.35}.mq p span{display:block;font-size:13px}.mq button,.mq output a{font:600 14px Alexandria,system-ui,sans-serif;border:0;border-radius:99px;padding:12px 18px;cursor:pointer;background:#f1e8b9;color:#171210;text-decoration:none}
.mq [data-activate],.mq output a{background:#fe4d33}.mq form{flex:1 0 100%}.mq form[hidden]{display:none}.mq label{font-size:13px}.mq textarea{width:100%;font:inherit;border:1px solid #bdb27c;border-radius:12px;padding:10px;margin:6px 0;background:#fff}.mq output{flex:1 0 100%;font-size:14px}.mq output:empty{display:none}body{padding-bottom:170px}</style><script src="/preview.js" defer></script>`;

export function createApp({ db, base, whatsapp = '', setupCode, webhook = '', trustProxy = false, pixel = '' }) {
  pixel = /^\d{8,20}$/.test(pixel) ? pixel : '';
  const clientIp = (req) => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || 'unknown';
  // Per-address limits are kept in the database, so they hold on serverless hosting too.
  function limited(req, key, max) {
    const id = `${key}:${clientIp(req)}`;
    if (db.recentHits(id, 3_600_000) >= max) return true;
    db.hit(id);
    return false;
  }
  async function notify(data, token) {
    try {
      await fetch(webhook, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ event: 'new_request', preview: `${base}/p/${token}`, ...data }),
      });
    } catch (e) { console.error('Webhook failed:', e.message); }
  }
  const crm = createCrm({ db, base, send, redirect, body, clean, validate, clientIp, setupCode });

  return async function handle(req, res, later = []) {
  const url = new URL(req.url, base);
  const path = url.pathname;
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (get && (path === '/' || path === '/ar')) return send(res, 200, landingPage(path === '/ar' ? 'ar' : 'en', { base, whatsapp, pixel }), undefined, pixel ? { 'Content-Security-Policy': PIXEL_CSP } : {});
  if (get && (path === '/privacy' || path === '/ar/privacy')) return send(res, 200, privacyPage(path.startsWith('/ar') ? 'ar' : 'en', pixel));

  if (req.method === 'POST' && path === '/api/requests') {
    if (!String(req.headers['content-type']).startsWith('application/json')) return json(res, 415, { ok: false });
    let input;
    try { input = JSON.parse(await body(req)); } catch (e) { return json(res, e.status || 400, { ok: false }); }
    if (input?.website_url) return json(res, 200, { ok: true }); // honeypot
    const { data, errors } = validate(input || {});
    if (errors.length) return json(res, 422, { ok: false, errors });
    if (limited(req, 'new', 5)) return json(res, 429, { ok: false });
    // The same business sending twice is kept as one lead; what it sent is noted, nothing is overwritten.
    const again = db.byPhone(data.whatsapp).find((r) => r.data.name.toLowerCase() === data.name.toLowerCase());
    if (again) {
      const extra = [data.instagram && `Instagram @${data.instagram}`, data.inspiration && `inspiration ${data.inspiration}`].filter(Boolean).join(', ');
      db.log(again.token, 'Website form', 'customer', `Submitted the form again${extra ? `: ${extra}` : ''}`);
      return json(res, 201, { ok: true });
    }
    const { token } = db.create(data, clean(input.source, 60));
    console.log(`New request: ${data.name} → ${base}/p/${token}`);
    if (webhook) later.push(() => notify(data, token)); // sent only once the lead is saved
    return json(res, 201, { ok: true });
  }

  let m = path.match(/^\/api\/p\/([\w-]{22})\/(activate|feedback)$/);
  if (m && req.method === 'POST') {
    const r = db.byToken(m[1]);
    if (!r || r.deleted_at || r.status === 'cancelled') return json(res, 404, { ok: false });
    if (!String(req.headers['content-type']).startsWith('application/json')) return json(res, 415, { ok: false });
    if (limited(req, 'act', 20)) return json(res, 429, { ok: false });
    let input;
    try { input = JSON.parse((await body(req)) || '{}'); } catch { return json(res, 400, { ok: false }); }
    if (m[2] === 'activate') {
      if (r.status !== 'published' && r.status !== 'activation_requested') {
        db.update(r.token, { status: 'activation_requested' }, [['Customer', 'customer', 'Pressed "Activate my website"']]);
      }
    } else {
      const note = clean(input?.note, 1000);
      if (!note) return json(res, 422, { ok: false });
      db.update(r.token, { feedback: `${r.feedback}${r.feedback ? '\n\n' : ''}${note}`.slice(-4000) }, [['Customer', 'customer', `Asked for changes: ${note}`]]);
    }
    return json(res, 200, { ok: true });
  }

  m = path.match(/^\/(p|s)\/([\w-]+)$/);
  if (m && get) {
    const preview = m[1] === 'p';
    const r = preview ? db.byToken(m[2]) : db.bySlug(m[2]);
    if (!r || r.deleted_at || r.status === 'cancelled' || (!preview && r.status !== 'published')) return send(res, 404, 'This page is not available.', 'text/plain; charset=utf-8');
    const lang = siteLanguage(r.data, url.searchParams.get('lang') || r.data.ui);
    return send(res, 200, renderSite(r.data, {
      lang,
      switchHref: `${path}?lang=${lang === 'ar' ? 'en' : 'ar'}`,
      extraHead: preview ? BAR_CSS : '',
      before: preview ? previewBar(r, lang, whatsapp) : '',
    }), undefined, preview ? { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } : {});
  }

  if (path === '/admin' || path.startsWith('/admin/')) return crm(req, res, url);

  send(res, 404, 'Page not found.', 'text/plain; charset=utf-8');
};
}

export { send };
