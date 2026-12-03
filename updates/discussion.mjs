import {plain} from './core.mjs';
import {entryHref} from './entry-links.mjs?v=2';

const chatHome = 'https://chatgpt.com/';
// Leave room for redirects on clients with an 8 KB request-target limit.
const maxLinkLength = 7000;

export function createDiscussion({id, reference, title, sources, body}) {
  const text = plain(body).replace(/\s+/gu, ' ').trim();
  const excerpt = text.length <= 420 ? text : text.slice(0, 420).replace(/\s+\S*$/u, '') + ' …';
  const context = [
    'Ich möchte diesen Beitrag mit dir diskutieren. Bitte ziehe zur Einordnung die Originalquelle heran.',
    reference + '\n' + title,
    ...sources.map((url, i) => (i === 0 ? 'Quelle' : 'Weitere Quelle') + ' · ' + url),
    'Archiveintrag · ' + entryHref(id),
    excerpt && 'Auszug aus dem Archiv\n' + excerpt
  ].filter(Boolean).join('\n\n');

  const section = document.createElement('div');
  section.className = 'entry-discussion';
  const label = document.createElement('label');
  label.textContent = 'Deine Frage an ChatGPT (optional)';
  const question = document.createElement('textarea');
  question.rows = 2;
  question.placeholder = 'Ich frage mich, …';
  label.append(question);

  const actions = document.createElement('div');
  actions.className = 'discussion-actions';
  const open = document.createElement('a');
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'text-button';
  copy.textContent = 'Prompt kopieren';
  actions.append(open, copy);

  const hint = document.createElement('p');
  hint.className = 'hint';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const manual = document.createElement('textarea');
  manual.setAttribute('aria-label', 'Prompt zum manuellen Kopieren');
  manual.readOnly = true;
  manual.rows = 5;
  section.append(label, actions, hint, status, manual);

  let prompt;
  function update() {
    const query = question.value.trim();
    const ending = query ? 'Meine Frage\n' + query :
      'Falls meine Frage noch offen ist, frag mich kurz, was ich vertiefen möchte.\n\nIch frage mich, …';
    prompt = context + '\n\n' + ending;
    const url = new URL(chatHome);
    url.searchParams.set('q', prompt);
    const fits = url.href.length <= maxLinkLength;
    open.href = fits ? url.href : chatHome;
    open.textContent = fits ? 'Mit ChatGPT diskutieren ↗' : 'ChatGPT öffnen ↗';
    hint.hidden = fits;
    hint.textContent = fits ? '' : 'Für diesen langen Text bitte zuerst den Prompt kopieren und in ChatGPT einfügen.';
    status.textContent = '';
    manual.hidden = true;
  }
  question.addEventListener('input', update);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      manual.hidden = true;
      status.textContent = 'Prompt kopiert.';
    } catch {
      manual.value = prompt;
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = 'Der Prompt ist zum Kopieren markiert.';
    }
  });
  update();
  return section;
}
