export function entryHref(id) {
  const url = new URL('./', location.href);
  url.searchParams.set('entry', id);
  return url.href;
}

export function setEntryInAddressBar(id) {
  const url = new URL(location.href);
  if (id == null) url.searchParams.delete('entry');
  else url.searchParams.set('entry', id);
  history.replaceState(history.state, '', url);
}

export function entryLink(label, id, open, className) {
  const link = document.createElement('a');
  link.textContent = label;
  link.className = className;
  link.href = entryHref(id);
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open();
  });
  return link;
}

export function copyEntryButton(id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = 'Link kopieren';
  button.setAttribute('aria-live', 'polite');
  button.addEventListener('click', async () => {
    const url = entryHref(id);
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'Link kopiert';
    } catch {
      window.prompt('Beitragslink zum Kopieren', url);
    }
  });
  return button;
}
