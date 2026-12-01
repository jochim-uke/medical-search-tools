const dateFormat = new Intl.DateTimeFormat('de-DE', {day:'2-digit', month:'2-digit', year:'numeric'});

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function actionButton(label, handler) {
  const button = element('button', label, 'text-button');
  button.type = 'button';
  button.onclick = () => handler(button);
  return button;
}

export function createCommentSection({entryId, getComments, setComments, isAdmin, api, reload}) {
  const section = element('section', undefined, 'detail-section');
  const list = element('div');
  const status = element('p');
  status.setAttribute('role', 'status');
  const form = element('form');
  const authorLabel = element('label', 'Autor (Pflichtfeld)');
  const author = element('input');
  author.name = 'author';
  author.autocomplete = 'name';
  author.required = true;
  author.maxLength = 100;
  author.placeholder = 'Dein Name';
  author.readOnly = isAdmin();
  author.value = author.readOnly ? 'Admin' : '';
  authorLabel.append(author);
  const bodyLabel = element('label', 'Neuer Kommentar');
  const body = element('textarea');
  body.name = 'body';
  body.rows = 3;
  body.required = true;
  body.maxLength = 20000;
  body.placeholder = 'Deine Einschätzung, eine Frage oder eine Idee …';
  bodyLabel.append(body);
  const submit = element('button', 'Kommentar hinzufügen');
  submit.type = 'submit';
  form.append(authorLabel, bodyLabel, element('p', 'Dein Name und Kommentar werden öffentlich angezeigt.', 'hint'), submit);
  section.append(element('h3', 'Kommentare'), list, form, status);
  let pendingId = '';

  async function save(button, action, payload) {
    button.disabled = true;
    status.textContent = '';
    status.classList.remove('saved');
    try {
      const result = await api(action, payload);
      if (!result.ok || (action !== 'comment-delete' && !result.comment)) {
        throw new Error('Das Speichern konnte nicht bestätigt werden. Bitte erneut versuchen.');
      }
      const comments = getComments().filter(item => item.id !== payload.id);
      if (result.comment) comments.push(result.comment);
      setComments(comments);
      drawList();
      status.textContent = action === 'comment-delete' ? 'Kommentar gelöscht.' : 'Kommentar gespeichert.';
      status.classList.add('saved');
      return true;
    } catch (error) {
      status.textContent = error.message || 'Speichern fehlgeschlagen. Bitte erneut versuchen.';
      if (error.status === 401 && !isAdmin()) {
        author.readOnly = false;
        if (author.value === 'Admin') author.value = '';
        drawList();
      }
      // Refresh the underlying version. Keep an open edit and its text until the user cancels.
      if (error.status === 409) {
        try { await reload(); } catch { /* The original error stays visible. */ }
      }
      return false;
    } finally {
      button.disabled = false;
    }
  }

  function editComment(row, comment) {
    const input = element('textarea');
    input.rows = 4;
    input.maxLength = 20000;
    input.value = comment.body;
    input.setAttribute('aria-label', 'Kommentar bearbeiten');
    const cancel = actionButton('Abbrechen', drawList);
    const apply = actionButton('Änderung speichern', async button => {
      if (!input.value.trim()) { status.textContent = 'Bitte einen Kommentar eingeben.'; return; }
      input.readOnly = true;
      cancel.disabled = true;
      try {
        await save(button, 'comment-update', {id:comment.id, version:comment.version, body:input.value});
      } finally {
        input.readOnly = false;
        cancel.disabled = false;
      }
    });
    row.replaceChildren(input, apply, cancel);
    input.focus();
  }

  function drawList() {
    list.replaceChildren();
    const comments = getComments().filter(item => item.entry_id === entryId);
    comments.sort((a,b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    for (const comment of comments) {
      const row = element('div', undefined, 'comment');
      const meta = element('div', undefined, 'comment-meta');
      meta.append(element('strong', comment.author || 'Ohne Autorenangabe (Altbestand)'), element('small', dateFormat.format(new Date(comment.created_at))));
      if (comment.author_is_admin) meta.append(element('span', 'Admin', 'admin-badge'));
      row.append(meta, element('p', comment.body));
      if (isAdmin()) {
        const actions = element('div', undefined, 'comment-actions');
        actions.append(actionButton('Bearbeiten', () => editComment(row, comment)), actionButton('Löschen', button => {
          if (window.confirm('Diesen Kommentar löschen?')) save(button, 'comment-delete', {id:comment.id, version:comment.version});
        }));
        row.append(actions);
      }
      list.append(row);
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!author.value.trim() || !body.value.trim()) {
      status.textContent = !author.value.trim() ? 'Bitte deinen Namen eingeben.' : 'Bitte einen Kommentar eingeben.';
      return;
    }
    pendingId ||= crypto.randomUUID();
    body.readOnly = true;
    author.readOnly = true;
    try {
      const saved = await save(submit, 'comment-add', {id:pendingId, entry_id:entryId, author:author.value, body:body.value});
      if (saved) { pendingId = ''; body.value = ''; }
    } finally {
      body.readOnly = false;
      author.readOnly = isAdmin();
    }
  };
  form.addEventListener('input', () => { pendingId = ''; });
  drawList();
  return section;
}
