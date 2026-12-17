import { CATEGORIES, esc } from './generate.js';

const COPY = {
  en: {
    title: 'Mawqi3i · Your business, online in 24 hours', desc: 'A professional website for your business in Qatar. See it free first. QAR 250 a month, cancel anytime.',
    other: ['/ar', 'العربية', 'ar'], h1: 'Your business, online in 24 hours.', agency: 'Agency website', agencyPrice: 'QAR 3,000 to 5,000', only: 'Only', per: 'QAR / month', perks: 'Free preview · Cancel anytime',
    name: 'Business name', category: 'Type of business', choose: 'Choose one', whatsapp: 'WhatsApp number', whatsappPh: '5512 3456', instagram: 'Instagram', inspiration: 'Inspiration', inspirationPh: 'Site you like', optional: 'optional',
    submit: 'Get my free preview', sending: 'Sending…', note: 'We send your preview on WhatsApp. Live within 24 hours of your approval and subscription.',
    doneH: 'We have your details.', doneP: 'Your private preview link will come to you on WhatsApp. Looking is free.', again: 'Send another business',
    err: { name: 'Enter your business name.', category: 'Choose your type of business.', whatsapp: 'Enter a valid WhatsApp number.', limit: 'Too many requests. Please try again in an hour.', net: 'That did not send. Please try again.' },
    wa: 'Chat with us', privacy: 'Privacy', noscript: 'Please turn on JavaScript to send the form.',
  },
  ar: {
    title: 'موقعي · مشروعك على الإنترنت خلال 24 ساعة', desc: 'موقع احترافي لمشروعك في قطر. شاهده مجاناً أولاً. 250 ر.ق شهرياً، وألغِ متى شئت.',
    other: ['/', 'English', 'en'], h1: 'مشروعك على الإنترنت خلال 24 ساعة', agency: 'موقع عبر وكالة', agencyPrice: 'من 3,000 إلى 5,000 ر.ق', only: 'فقط', per: 'ر.ق / شهرياً', perks: 'معاينة مجانية · ألغِ متى شئت',
    name: 'اسم المشروع', category: 'نوع النشاط', choose: 'اختر', whatsapp: 'رقم واتساب', whatsappPh: '5512 3456', instagram: 'إنستغرام', inspiration: 'للإلهام', inspirationPh: 'رابط موقع أعجبك', optional: 'اختياري',
    submit: 'أرسلوا لي معاينة مجانية', sending: 'جارٍ الإرسال…', note: 'نرسل المعاينة على واتساب. ويُنشر موقعك خلال 24 ساعة من موافقتك واشتراكك.',
    doneH: 'وصلتنا بياناتك', doneP: 'سيصلك رابط المعاينة الخاص على واتساب. المشاهدة مجانية.', again: 'أرسل مشروعاً آخر',
    err: { name: 'اكتب اسم المشروع.', category: 'اختر نوع النشاط.', whatsapp: 'اكتب رقم واتساب صحيحاً.', limit: 'طلبات كثيرة. حاول بعد ساعة.', net: 'تعذر الإرسال. حاول مجدداً.' },
    wa: 'راسلنا', privacy: 'الخصوصية', noscript: 'فعّل جافاسكربت لإرسال النموذج.',
  },
};

const head = (lang, title, desc, extra = '') => `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#fff8d4">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><link rel="icon" href="/assets/icon.png">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400;600;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/styles.css">${extra}</head>`;

const logo = (cls, alt = 'موقعي Mawqi3i, powered by XTECH') => `<img class="${cls}" src="/assets/logo.png" width="1072" height="433" alt="${alt}">`;

export function landingPage(lang, { base, whatsapp, pixel = '' }) {
  const t = COPY[lang];
  const opts = Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${c[lang]}</option>`).join('');
  const field = (name, label, control) => `<div class="field"><label for="f-${name}">${label}</label>${control}<p class="error" id="e-${name}" hidden></p></div>`;
  const ld = { '@context': 'https://schema.org', '@type': 'Service', name: 'Mawqi3i', areaServed: 'QA', url: base, offers: { '@type': 'Offer', price: '250', priceCurrency: 'QAR' } };

  return `${head(lang, t.title, t.desc, `<link rel="canonical" href="${base}${lang === 'ar' ? '/ar' : '/'}"><link rel="alternate" hreflang="en" href="${base}/"><link rel="alternate" hreflang="ar" href="${base}/ar"><script type="module" src="/app.js"></script>${pixel ? `<script src="/pixel.js" data-id="${pixel}"></script>` : ''}<script type="application/ld+json">${JSON.stringify(ld)}</script>`)}
<body class="one" data-copy="${esc(JSON.stringify({ err: t.err, sending: t.sending }))}">
<main class="screen">
<section class="side">
  <header class="nav"><a href="${lang === 'ar' ? '/ar' : '/'}" class="brand">${logo('logo')}</a><a href="${t.other[0]}" lang="${t.other[2]}">${t.other[1]}</a></header>
  <div class="middle">
    <div class="pitch">
    <h1>${t.h1}</h1>
    <div class="offer">
      <p class="was">${t.agency} <s><bdi>${t.agencyPrice}</bdi></s></p>
      <p class="now"><small>${t.only}</small> <strong>250</strong> <span>${t.per}</span></p>
      <p class="perks">${t.perks}</p>
    </div>
    </div>
    <div class="entry">
    <form id="request" novalidate>
      ${field('name', t.name, '<input id="f-name" name="name" required maxlength="60" autocomplete="organization">')}
      ${field('category', t.category, `<select id="f-category" name="category" required><option value="">${t.choose}</option>${opts}</select>`)}
      ${field('whatsapp', t.whatsapp, `<input id="f-whatsapp" name="whatsapp" required type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="20" placeholder="${t.whatsappPh}">`)}
      ${field('instagram', `${t.instagram} <small>${t.optional}</small>`, '<input id="f-instagram" name="instagram" maxlength="100" dir="ltr" placeholder="@yourbusiness">')}
      ${field('inspiration', `${t.inspiration} <small>${t.optional}</small>`, `<input id="f-inspiration" name="inspiration" inputmode="url" maxlength="200" dir="auto" placeholder="${t.inspirationPh}">`)}
      <div class="trap" aria-hidden="true"><label>Leave empty<input name="website_url" tabindex="-1" autocomplete="off"></label></div>
      <p class="error full" id="form-error" role="alert" hidden></p>
      <button class="btn full" type="submit">${t.submit}</button>
      <noscript><p class="full">${t.noscript}</p>${pixel ? `<img height="1" width="1" alt="" style="display:none" src="https://www.facebook.com/tr?id=${pixel}&ev=PageView&noscript=1">` : ''}</noscript>
    </form>
    <div class="done" id="done" hidden tabindex="-1"><i></i><i></i><h2>${t.doneH}</h2><p>${t.doneP}</p><button type="button" id="again">${t.again}</button></div>
    <p class="note">${t.note}</p>
    </div>
  </div>
  <footer>${whatsapp ? `<a href="https://wa.me/${whatsapp}" target="_blank" rel="noopener">${t.wa}</a>` : ''}<a href="${lang === 'ar' ? '/ar' : ''}/privacy">${t.privacy}</a></footer>
</section>
</main>
</body></html>`;
}

export function privacyPage(lang, pixel = '') {
  const ar = lang === 'ar';
  const title = ar ? 'الخصوصية' : 'Privacy';
  const items = ar
    ? [['ما الذي نجمعه', 'البيانات التي تكتبها في النموذج، وأي ملاحظات ترسلها من صفحة المعاينة، والموقع أو رابط الإعلان الذي وصلت منه.'], ['لماذا', 'لإعداد موقعك والتواصل معك بشأنه عبر واتساب أو الهاتف.'], ['ما يظهر في موقعك', 'اسم المشروع ووصفه وخدماته وأرقام التواصل وإنستغرام تظهر في المعاينة، وفي الموقع المنشور بعد موافقتك.'], ['رابط المعاينة', 'الرابط غير مدرج في محركات البحث، لكن كل من لديه الرابط يستطيع فتحه.'], ['خدمات خارجية', 'تُحمَّل الخطوط من Google Fonts.'], ['الحذف', 'يمكنك طلب حذف بياناتك في أي وقت.']].concat(pixel ? [['قياس الإعلانات', 'نستخدم Meta Pixel في الصفحة الرئيسية لمعرفة فعالية إعلاناتنا على فيسبوك وإنستغرام. يسجّل زيارة الصفحة وإرسال الطلب، ولا نرسل إليه اسمك أو رقمك.']] : [])
    : [['What we collect', 'What you type into the form, any notes you send from your preview page, and which site or ad link brought you here.'], ['Why', 'To prepare your website and talk to you about it on WhatsApp or by phone.'], ['What appears on your website', 'Your business name, description, services, contact numbers and Instagram appear on your preview, and on the published site once you approve it.'], ['Your preview link', 'It is hidden from search engines, but anyone who has the link can open it.'], ['Outside services', 'Fonts load from Google Fonts.'], ['Deletion', 'You can ask us to delete your details at any time.']].concat(pixel ? [['Ad measurement', 'We use the Meta Pixel on the home page to see how well our Facebook and Instagram ads work. It records the page visit and a submitted request. We do not send it your name or number.']] : []);
  return `${head(lang, `${title} · Mawqi3i`, title)}<body><header class="nav"><a href="${ar ? '/ar' : '/'}" class="brand">${logo('logo')}</a></header>
<main class="prose"><h1>${title}</h1>${items.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}</main></body></html>`;
}
