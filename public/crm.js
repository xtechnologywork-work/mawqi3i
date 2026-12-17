// Drag a card between pipeline lanes. The lead page does the same with a plain form.
let dragged = null;
document.querySelectorAll('.board article').forEach((card) => {
  card.addEventListener('dragstart', (e) => {
    dragged = card;
    e.dataTransfer.setData('text/plain', card.dataset.token);
    e.dataTransfer.effectAllowed = 'move';
  });
  card.addEventListener('dragend', () => { dragged = null; });
});
document.querySelectorAll('.lane').forEach((lane) => {
  lane.addEventListener('dragover', (e) => { if (dragged) { e.preventDefault(); lane.classList.add('over'); } });
  lane.addEventListener('dragleave', (e) => { if (!lane.contains(e.relatedTarget)) lane.classList.remove('over'); });
  lane.addEventListener('drop', (e) => {
    e.preventDefault();
    lane.classList.remove('over');
    if (!dragged || dragged.closest('.lane') === lane) return;
    const form = document.createElement('form');
    form.method = 'post';
    form.action = '/admin/status';
    for (const [name, value] of [['token', dragged.dataset.token], ['version', dragged.dataset.version], ['status', lane.dataset.status]]) {
      form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value }));
    }
    document.body.append(form);
    form.submit();
  });
});

document.querySelectorAll('form[data-confirm]').forEach((form) => form.addEventListener('submit', (e) => {
  if (!window.confirm(form.dataset.confirm)) e.preventDefault();
}));
// A second click while saving must not send the form twice.
document.querySelectorAll('form[method=post]').forEach((form) => form.addEventListener('submit', (e) => {
  if (form.dataset.sent) e.preventDefault();
  else if (!e.defaultPrevented) form.dataset.sent = '1';
}));
// Coming back with the browser's back button must leave the forms usable.
window.addEventListener('pageshow', () => document.querySelectorAll('form[data-sent]').forEach((form) => delete form.dataset.sent));
