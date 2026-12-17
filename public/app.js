const $ = (s) => document.querySelector(s);
const lang = document.documentElement.lang;
const copy = JSON.parse(document.body.dataset.copy);
const form = $('#request');
const params = new URLSearchParams(location.search);
const referrer = document.referrer && new URL(document.referrer).host !== location.host ? new URL(document.referrer).host : '';
const source = params.get('utm_source') || params.get('ref') || referrer;

/* ---------- request form ---------- */
const required = ['name', 'category', 'whatsapp'];
function setError(name, on) {
  const input = form.elements[name];
  const msg = $(`#e-${name}`);
  input.setAttribute('aria-invalid', String(on));
  msg.hidden = !on;
  msg.textContent = on ? copy.err[name] : '';
  input.setAttribute('aria-describedby', on ? `e-${name}` : '');
}
const valid = (name) => {
  const v = form.elements[name].value.trim();
  if (name !== 'whatsapp') return v !== '';
  const latin = v.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const digits = latin.replace(/\D/g, '');
  return (digits.length === 8 && !latin.startsWith('+')) || (digits.length >= 10 && digits.length <= 15);
};
required.forEach((n) => form.elements[n].addEventListener('input', () => valid(n) && setError(n, false)));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const bad = required.filter((n) => !valid(n));
  required.forEach((n) => setError(n, bad.includes(n)));
  if (bad.length) return form.elements[bad[0]].focus();

  const button = form.querySelector('[type=submit]');
  const label = button.textContent;
  const error = $('#form-error');
  button.disabled = true;
  button.textContent = copy.sending;
  error.hidden = true;
  try {
    const res = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), ui: lang, source }),
    });
    if (res.status === 422) {
      const { errors } = await res.json();
      errors.forEach((n) => setError(n, true));
      return form.elements[errors[0]].focus();
    }
    if (!res.ok) throw new Error(res.status === 429 ? copy.err.limit : copy.err.net);
    window.fbq?.('track', 'Lead');
    form.reset();
    form.hidden = true;
    $('#done').hidden = false;
    $('#done').focus();
  } catch (err) {
    error.textContent = err.message === copy.err.limit ? err.message : copy.err.net;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
});
$('#again').addEventListener('click', () => {
  $('#done').hidden = true;
  form.hidden = false;
  form.elements.name.focus();
});
