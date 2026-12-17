const bar = document.querySelector('.mq');
const out = bar.querySelector('output');
const form = bar.querySelector('form');
const activate = bar.querySelector('[data-activate]');

const post = (action, body) => fetch(`/api/p/${bar.dataset.token}/${action}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => { if (!r.ok) throw new Error(); });

bar.querySelector('[data-open]').addEventListener('click', () => {
  form.hidden = !form.hidden;
  if (!form.hidden) form.querySelector('textarea').focus();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await post('feedback', { note: form.querySelector('textarea').value });
    form.reset();
    form.hidden = true;
    out.textContent = bar.dataset.sent;
  } catch { out.textContent = bar.dataset.fail; }
});

activate.addEventListener('click', async () => {
  activate.disabled = true;
  try {
    await post('activate', {});
    out.textContent = bar.dataset.done + ' ';
    if (bar.dataset.wa) {
      const a = Object.assign(document.createElement('a'), { href: bar.dataset.wa, textContent: bar.dataset.walabel, target: '_blank', rel: 'noopener' });
      out.append(a);
    }
  } catch {
    activate.disabled = false;
    out.textContent = bar.dataset.fail;
  }
});
