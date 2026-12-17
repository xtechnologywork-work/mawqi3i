// The website generator. One source of truth: the server renders private previews
// and published sites with it, and the landing page runs the same code in the
// browser for the live "type your name" demo.

export const CATEGORIES = {
  restaurant: { en: 'Restaurant', ar: 'مطعم', offer: ['Our menu', 'قائمتنا'], act: ['Order on WhatsApp', 'اطلب عبر واتساب'], ground: '#1f3d2b', ink: '#fbf4e6', accent: '#f2b134', on: '#1f1a0a', art: 'plates' },
  cafe: { en: 'Café', ar: 'مقهى', offer: ['What we serve', 'ماذا نقدم'], act: ['Order on WhatsApp', 'اطلب عبر واتساب'], ground: '#3a241b', ink: '#f7ece0', accent: '#e8a87c', on: '#2a1710', art: 'cups' },
  cleaning: { en: 'Cleaning company', ar: 'شركة تنظيف', offer: ['Our services', 'خدماتنا'], act: ['Book on WhatsApp', 'احجز عبر واتساب'], ground: '#e4f4f6', ink: '#08343d', accent: '#0b7285', on: '#ffffff', art: 'bubbles' },
  barbershop: { en: 'Barbershop', ar: 'صالون حلاقة رجالي', offer: ['Cuts and care', 'خدمات الحلاقة'], act: ['Book on WhatsApp', 'احجز عبر واتساب'], ground: '#151515', ink: '#f3efe6', accent: '#d8362a', on: '#ffffff', art: 'stripes' },
  salon: { en: 'Beauty salon', ar: 'صالون تجميل', offer: ['Our treatments', 'خدمات التجميل'], act: ['Book on WhatsApp', 'احجزي عبر واتساب'], ground: '#f8e6e4', ink: '#4a1830', accent: '#8c2f55', on: '#ffffff', art: 'petals' },
  clinic: { en: 'Clinic or medical centre', ar: 'عيادة أو مركز طبي', offer: ['Our services', 'خدماتنا'], act: ['Book on WhatsApp', 'احجز عبر واتساب'], ground: '#f2f6fb', ink: '#0d2440', accent: '#1d5fd1', on: '#ffffff', art: 'cross' },
  car: { en: 'Car services', ar: 'خدمات سيارات', offer: ['What we do', 'ماذا نعمل'], act: ['Book on WhatsApp', 'احجز عبر واتساب'], ground: '#10202a', ink: '#eef4f7', accent: '#ffd23f', on: '#141005', art: 'wheel' },
  retail: { en: 'Retail store', ar: 'متجر', offer: ['In the shop', 'في المتجر'], act: ['Ask on WhatsApp', 'اسأل عبر واتساب'], ground: '#f4efe8', ink: '#1d1b18', accent: '#2d5a45', on: '#ffffff', art: 'arches' },
  other: { en: 'Other business', ar: 'نشاط آخر', offer: ['What we offer', 'ما نقدمه'], act: ['Message us on WhatsApp', 'راسلنا عبر واتساب'], ground: '#14213d', ink: '#f5f5f2', accent: '#fca311', on: '#14213d', art: 'arches' },
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const splitList = (s) => String(s ?? '').split(/[\n,،]+/).map((x) => x.trim()).filter(Boolean).slice(0, 12);

export const instagramHandle = (s) => {
  const m = String(s ?? '').trim().replace(/^@/, '').replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').split(/[/?#]/)[0];
  return /^[A-Za-z0-9._]{1,30}$/.test(m) ? m : '';
};

const circle = (cx, cy, r, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;

// Drawn artwork per trade. Flat shapes only; photographs of the real business replace it later.
function artwork(kind, a, i) {
  const ring = (cx, cy, r, w, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const art = {
    plates: circle(250, 190, 165, i) + ring(250, 190, 120, 10, a) + circle(250, 190, 62, a) + circle(55, 300, 46, a) + circle(375, 45, 24, i),
    cups: circle(175, 200, 140, i) + circle(175, 200, 105, a) + ring(318, 200, 48, 24, i) + circle(330, 58, 28, a) + circle(48, 58, 16, i),
    bubbles: circle(230, 215, 135, a) + circle(92, 105, 68, i, 'opacity=".16"') + circle(350, 80, 52, a, 'opacity=".55"') + circle(195, 165, 30, '#fff', 'opacity=".8"') + circle(62, 290, 30, a) + circle(370, 300, 20, i, 'opacity=".3"'),
    stripes: `<clipPath id="p"><rect x="130" y="10" width="140" height="340" rx="70"/></clipPath><g clip-path="url(#p)"><rect width="400" height="360" fill="${i}"/>${[0, 1, 2, 3, 4, 5].map((n) => `<path d="M100 ${n * 90 - 90}l220 120v34L100 ${n * 90 - 56}z" fill="${a}"/>`).join('')}</g>`,
    petals: [0, 60, 120, 180, 240, 300].map((r) => `<ellipse cx="200" cy="95" rx="52" ry="88" fill="${a}" opacity="${r % 120 ? '.45' : '.9'}" transform="rotate(${r} 200 180)"/>`).join('') + circle(200, 180, 46, i),
    cross: circle(200, 180, 160, a) + `<rect x="166" y="80" width="68" height="200" rx="20" fill="#fff"/><rect x="100" y="146" width="200" height="68" rx="20" fill="#fff"/>` + circle(358, 52, 22, i),
    wheel: ring(200, 180, 130, 48, i) + circle(200, 180, 38, a) + [0, 72, 144, 216, 288].map((r) => `<rect x="190" y="70" width="20" height="90" rx="10" fill="${a}" transform="rotate(${r} 200 180)"/>`).join(''),
    arches: `<path d="M30 350V180a80 80 0 01160 0v170z" fill="${a}"/><path d="M210 350V130a80 80 0 01160 0v220z" fill="${i}"/>` + circle(110, 52, 34, i) + circle(290, 250, 34, a),
  }[kind];
  return `<svg viewBox="0 0 400 360" aria-hidden="true">${art}</svg>`;
}

const UI = {
  en: { hello: 'Visit us', call: 'Call', insta: 'Instagram', find: 'Find us', map: 'Open in Maps', talk: 'Talk to us', other: 'العربية', made: 'Website by Mawqi3i', fallback: (cat, area) => `${cat}${area ? ` in ${area}` : ''}. Message us to ask, order or book.` },
  ar: { hello: 'زورونا', call: 'اتصل', insta: 'إنستغرام', find: 'موقعنا', map: 'افتح في الخرائط', talk: 'تواصل معنا', other: 'English', made: 'تصميم موقعي', fallback: (cat, area) => `${cat}${area ? ` في ${area}` : ''}. راسلنا للاستفسار أو الطلب أو الحجز.` },
};

export function siteLanguage(data, wanted) {
  if (data.language === 'ar') return 'ar';
  if (data.language === 'en') return 'en';
  return wanted === 'ar' ? 'ar' : 'en';
}

export function renderSite(data, { lang: wanted, extraHead = '', before = '', switchHref = '' } = {}) {
  const lang = siteLanguage(data, wanted);
  const ar = lang === 'ar';
  const t = UI[lang];
  const c = CATEGORIES[data.category] || CATEGORIES.other;
  const pick = (en, arabic) => (ar ? data[arabic] || data[en] : data[en] || data[arabic]) || '';
  const name = pick('name', 'nameAr') || (ar ? 'اسم نشاطك' : 'Your Business');
  const services = splitList(pick('services', 'servicesAr'));
  const about = pick('description', 'descriptionAr') || t.fallback(c[lang], data.area);
  const wa = String(data.whatsapp ?? '').replace(/\D/g, '');
  const phone = String(data.phone ?? '').replace(/[^\d+]/g, '') || (wa ? `+${wa}` : '');
  const ig = instagramHandle(data.instagram);
  const waHref = wa ? `https://wa.me/${wa}` : '#contact';
  const maps = data.area ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.name || data.nameAr} ${data.area} Qatar`)}` : '';
  const size = name.length > 22 ? 'long' : name.length > 12 ? 'mid' : 'short';
  const ext = 'target="_blank" rel="noopener"';

  return `<!doctype html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)}</title><link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400;600;800&display=swap" rel="stylesheet">${extraHead}
<style>
:root{--g:${c.ground};--i:${c.ink};--a:${c.accent};--on:${c.on};--m:clamp(20px,5vw,72px)}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Alexandria,system-ui,sans-serif;background:var(--g);color:var(--i);line-height:1.6;overflow-x:hidden}
a{color:inherit}
.bar{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:20px var(--m)}
.bar b{font-weight:800;font-size:18px}.bar a{font-size:14px;text-decoration:none;padding:8px 0}
.hero{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center;padding:32px var(--m) 72px}
h1{font-weight:800;line-height:1.08;letter-spacing:${ar ? '0' : '-.035em'};font-size:clamp(44px,8vw,112px);overflow-wrap:anywhere}
h1.mid{font-size:clamp(40px,6.6vw,92px)}h1.long{font-size:clamp(34px,5vw,68px)}
.hero p{font-size:clamp(16px,1.5vw,20px);max-width:34em;margin:24px 0 32px}
.btn{display:inline-block;background:var(--a);color:var(--on);text-decoration:none;font-weight:600;padding:16px 28px;border-radius:99px}
.hero svg{display:block;width:100%;max-width:520px;margin:auto}
.offer{background:var(--i);color:var(--g);padding:80px var(--m)}
h2{font-size:clamp(28px,4vw,52px);line-height:1.15;font-weight:600;margin-bottom:32px}
.offer ul{list-style:none;columns:2 320px;column-gap:48px}
.offer li{break-inside:avoid;font-size:clamp(20px,2.4vw,30px);font-weight:300;padding:10px 0;display:flex;gap:16px;align-items:baseline}
.offer li::before{content:"";flex:0 0 12px;height:12px;border-radius:50%;background:var(--a)}
.contact{padding:88px var(--m);display:grid;grid-template-columns:1fr 1fr;gap:40px}
.contact p{font-size:18px;margin-bottom:20px}
.links{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.links a:not(.btn){padding:15px 24px;border-radius:99px;background:color-mix(in srgb,var(--i) 9%,var(--g));text-decoration:none}
footer{background:var(--a);color:var(--on);padding:56px var(--m) 32px}
footer strong{display:block;font-size:clamp(40px,10vw,140px);line-height:1.05;font-weight:800;overflow-wrap:anywhere}
footer a,footer span{font-size:13px;display:inline-block;margin-top:24px}
@media(max-width:720px){.hero,.contact{grid-template-columns:1fr}.hero{padding-top:8px;gap:32px;padding-bottom:56px}.hero svg{order:-1;max-width:300px}}
</style></head><body>${before}
<header class="bar"><b>${esc(name)}</b>${data.language === 'both' && switchHref ? `<a href="${esc(switchHref)}">${t.other}</a>` : `<a href="#contact">${t.talk}</a>`}</header>
<main><section class="hero"><div><h1 class="${size}">${esc(name)}</h1><p>${esc(about)}</p><a class="btn" href="${waHref}" ${wa ? ext : ''}>${c.act[ar ? 1 : 0]}</a></div>
${artwork(c.art, c.accent, c.ink)}</section>
${services.length ? `<section class="offer"><h2>${c.offer[ar ? 1 : 0]}</h2><ul>${services.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></section>` : ''}
<section class="contact" id="contact"><div><h2>${data.area ? t.find : t.hello}</h2>${data.area ? `<p>${esc(data.area)}</p><div class="links"><a href="${maps}" ${ext}>${t.map}</a></div>` : ''}</div>
<div><h2>${t.talk}</h2><div class="links">${wa ? `<a class="btn" href="${waHref}" ${ext}>WhatsApp</a>` : ''}${phone ? `<a href="tel:${esc(phone)}">${t.call} <bdi dir="ltr">${esc(phone)}</bdi></a>` : ''}${ig ? `<a href="https://instagram.com/${ig}" ${ext}>${t.insta}</a>` : ''}</div></div></section></main>
<footer><strong>${esc(name)}</strong><span>${t.made}</span></footer>
</body></html>`;
}
