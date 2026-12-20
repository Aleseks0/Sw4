// A "show" button next to a checklist line that points at a day.
export function appendOpenLink(node, date, openDate) {
  if (!date || typeof openDate !== 'function') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'outline checklist-open';
  button.textContent = 'Zobrazit';
  button.setAttribute('aria-label', `Zobrazit den ${date}`);
  button.addEventListener('click', () => openDate(date));
  node.append(' ', button);
}
