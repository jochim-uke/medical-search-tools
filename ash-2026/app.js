import {createCommentSection} from '../updates/comments.mjs';
import {copyEntryButton,entryLink,setEntryInAddressBar} from '../updates/entry-links.mjs?v=2';
import {createDiscussion} from '../updates/discussion.mjs';
import {isLateBreaking,abstractLabel,priorityOf,compareEntries,defaultSort,addedLabel} from './core.mjs?v=20261207-lba';
const base = 'https://tjjtemvclcgqmuhlnumr.supabase.co';
const headers = {apikey:'sb_publishable_ZYbal6vsT-gcmAHu-eugKw_h7Fif-1x', 'Content-Type':'application/json'};
const $ = id => document.getElementById(id);
const sessionKey = 'update-archive-token';
const session = () => sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey) || '';
const fields = ['diseases','methods'];
const collectionSlug = 'moderne-car-t-konstrukte';
const collectionTitle = 'Moderne CAR-T-Konstrukte';
const inCollection = entry => (entry.collections || []).includes(collectionSlug);
let entries = [];
let comments = [];
let commentsLoaded = false;
let commentRevision = 0;
let verifiedCommentSession = '';
let openCommentNumber = null;
let editorMode = 'add';
const savingPriorities = new Set();
const norm = text => String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[‐‑–—]/g,'-');
// A disease and a treatment can each place the same abstract in a main category.
const diseaseTopics = {
  lymphome: /lymphom|waldenstrom|\b(?:nhl|hl|chl|nlphl|nlpbl|lbcl|dlbcl|pmbl|pmbcl|fl|tfl|mzl|mcl|pcnsl|scnsl|lpl|wm|ptcl|aitl|alcl|enktl|sptcl|cll|sll|hgbl|bl)\b/,
  leukaemien: /leuk(?:a|ae|e)mi|\b(?:aml|all|cll|cml|cmml|jmml|hcl|apl|mpal|pll)\b/,
  'mds-mpn': /myelodysplas|myeloprolifer|myelofibros|(?:polycyth|polyzyth)\w* vera|(?:thrombozyth|thrombocyth)\w*mi|\b(?:mds|mpn|cmml|jmml|pmf|pv|et|cml|cnl|cel)\b/
};
const carTLabel = /\bcar[- ]?t\b/;
const alloTxLabel = /\ballo[- ]?(?:hsct|hszt|hct|szt|tx)\b|\ballogen\w* (?:stammzelltransplantation|knochenmarktransplantation|kmt|hsct|hct)\b/;

function matchesTopic(entry, topic) {
  if (!topic) return true;
  if (topic === 'late-breaking') return isLateBreaking(entry);
  if (topic === 'car-t') {
    return inCollection(entry) || entry.methods.some(tag => carTLabel.test(norm(tag))) || carTLabel.test(norm(entry.title));
  }
  if (topic === 'allo-tx') {
    return entry.methods.some(tag => alloTxLabel.test(norm(tag))) || alloTxLabel.test(norm(entry.title));
  }
  return Boolean(diseaseTopics[topic]) && entry.diseases.some(tag => diseaseTopics[topic].test(norm(tag)));
}
function node(tag, text, cls) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (cls) element.className = cls;
  return element;
}
async function request(path, options = {}) {
  const response = await fetch(base + path, {cache:'no-store',headers,...options});
  const body = await response.text();
  let result;
  try { result = body ? JSON.parse(body) : null; } catch { throw new Error('Ungültige Serverantwort.'); }
  if (!response.ok) {
    const error = new Error(result?.error || result?.message || 'Anfrage fehlgeschlagen.');
    error.code = result?.code;
    error.status = response.status;
    throw error;
  }
  return result;
}
function vocabulary(field) {
  return [...new Set(entries.flatMap(entry => entry[field]))].sort((a,b) => a.localeCompare(b,'de'));
}
function render() {
  const words = norm($('search').value).replace(/\bzipit[- ]?cel\b/g, 'zipid-cel').trim().split(/\s+/).filter(Boolean);
  const topic = $('topic-filter').querySelector('input:checked').value;
  const byEntry = new Map();
  for (const comment of comments) {
    if (!byEntry.has(comment.entry_id)) byEntry.set(comment.entry_id, []);
    byEntry.get(comment.entry_id).push(comment);
  }
  const matches = entries.filter(entry => {
    if (!matchesTopic(entry, topic)) return false;
    const haystack = norm([abstractLabel(entry), entry.title, entry.summary,...entry.methods,...entry.diseases,...(byEntry.get(entry.number) || []).map(c => c.author+' '+c.body),inCollection(entry) ? collectionTitle : '',isLateBreaking(entry) ? 'Late-Breaking' : ''].join(' '));
    const priority = $('priority').value;
    const method = $('methods').value;
    const matchesMethod = !method || entry.methods.includes(method);
    const collection = $('collection-filter').value;
    const matchesCollection = collection === 'all' || (collection === 'only' ? inCollection(entry) : !inCollection(entry));
    return (!$('diseases').value || entry.diseases.includes($('diseases').value)) && matchesMethod && matchesCollection && words.every(word => haystack.includes(word)) && (priority === '' || (priority === 'any' ? priorityOf(entry) > 0 : priorityOf(entry) === Number(priority)));
  }).sort((a,b) => compareEntries(a,b,$('sort').value));
  $('status').textContent = matches.length ? matches.length+' von '+entries.length+' Beiträgen' : 'Keine passenden Beiträge.';
  $('results').replaceChildren(...matches.map(entry => {
    const card = node('article','','ash-card');
    card.dataset.priority = priorityOf(entry);
    const tags = node('div','','tags');
    for (const field of fields) for (const value of entry[field]) {
      const tag = node('span',value,'tag');
      tag.title = field === 'methods' ? 'Methode / Medikamentenklasse' : 'Erkrankung';
      tags.append(tag);
    }
    if (inCollection(entry)) {
      const tag = node('span',collectionTitle,'tag collection-tag');
      tag.title = 'Manuelle Sammlung';
      tags.append(tag);
    }
    if (isLateBreaking(entry)) tags.append(node('span','Late-Breaking','tag collection-tag'));
    const isAsh = /^https:\/\/onlineprogram\.hematology\.org\/paper-details\.aspx\?pid=\d+$/.test(entry.source);
    const source = node('a',isAsh ? 'Originalabstract bei ASH ↗' : 'Quelle öffnen ↗');
    source.href = entry.source;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    const heading = node('div','','ash-card-heading');
    heading.append(node('small','Abstract '+abstractLabel(entry)),priorityControl(entry));
    const open = () => openComments(entry);
    const title = node('h2','');
    title.append(entryLink(entry.title,entry.number,open,'open-entry'));
    card.append(heading,title,tags,node('p',entry.summary),source);
    if (addedLabel(entry)) card.append(node('p',addedLabel(entry),'added-date'));
    if (entry.supplementary_source) {
      const additional = node('a','Ergänzende Quelle ↗');
      additional.href = entry.supplementary_source;
      additional.target = '_blank';
      additional.rel = 'noopener noreferrer';
      const paragraph = node('p','');
      paragraph.append(additional);
      card.append(paragraph);
    }
    const thread = byEntry.get(entry.number) || [];
    const matchingComment = words.length && thread.find(c => words.some(word => norm(c.author+' '+c.body).includes(word)));
    if (matchingComment) card.append(node('p','Kommentar · '+matchingComment.author+' · '+matchingComment.body.slice(0,300),'search-match'));
    const bottom = node('div','','entry-bottom');
    const read = entryLink('Lesen & kommentieren →',entry.number,open,'text-button');
    read.dataset.commentNumber = entry.number;
    bottom.append(read);
    if (commentsLoaded) bottom.append(node('span',thread.length+(thread.length === 1 ? ' Kommentar' : ' Kommentare')));
    card.append(bottom);
    return card;
  }));
}
function priorityControl(entry) {
  const group = node('div','','ash-priority');
  group.append(node('span','Priorität','priority-caption'));
  if (!session()) {
    group.append(node('span',priorityOf(entry) ? '+'.repeat(priorityOf(entry)) : 'Ohne','priority-readonly'));
    return group;
  }
  const controls = node('div','','priority-control');
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Priorität für Abstract '+abstractLabel(entry));
  controls.setAttribute('aria-busy',String(savingPriorities.has(entry.number)));
  for (let priority=0; priority<=3; priority++) {
    const label = priority ? '+'.repeat(priority) : '–';
    const button = node('button',label);
    button.type = 'button';
    button.dataset.priorityButton = entry.number+':'+priority;
    button.setAttribute('aria-label',priority ? 'Priorität '+label : 'Keine Priorität');
    button.setAttribute('aria-pressed',String(priorityOf(entry) === priority));
    button.title = priority ? 'Priorität '+label : 'Priorität entfernen';
    button.disabled = savingPriorities.has(entry.number);
    button.onclick = () => savePriority(entry,priority,controls);
    controls.append(button);
  }
  group.append(controls);
  return group;
}
async function savePriority(entry,priority,controls) {
  if (savingPriorities.has(entry.number) || priorityOf(entry) === priority) return;
  savingPriorities.add(entry.number);
  controls.setAttribute('aria-busy','true');
  controls.querySelectorAll('button').forEach(button => button.disabled = true);
  $('priority-feedback').textContent = 'Priorität wird gespeichert …';
  try {
    const saved = await request('/rest/v1/rpc/ash2026_set_priority',{method:'POST',body:JSON.stringify({session_token:session(),abstract_number:entry.number,new_priority:priority,expected_version:entry.priority_version || 0})});
    entries = entries.map(item => item.number === entry.number ? {...item,...saved} : item);
    $('priority-feedback').textContent = 'Abstract '+abstractLabel(entry)+': '+(priority ? 'Priorität '+ '+'.repeat(priority)+' gespeichert.' : 'Priorität entfernt.');
  } catch(error) {
    if (error.code === '42501') forget();
    if (error.code === '40001') await refresh();
    $('priority-feedback').textContent = error.code === '40001' ? 'Die Priorität wurde auf einem anderen Gerät geändert. Die Ansicht wurde aktualisiert; bitte erneut auswählen.' : 'Priorität nicht gespeichert: '+error.message;
  } finally {
    savingPriorities.delete(entry.number);
    const active = document.activeElement;
    const restoreFocus = controls.contains(active) || active === document.body;
    render();
    if (restoreFocus) {
      const target = document.querySelector('[data-priority-button="'+entry.number+':'+priority+'"]') || $('priority');
      target.focus({preventScroll:true});
    }
  }
}
async function refresh() {
  try {
    const next = [];
    for (let offset=0;; offset+=500) {
      const page = await request('/rest/v1/ash2026_abstracts?select=*&order=number.asc&limit=500&offset='+offset);
      next.push(...page);
      if (page.length < 500) break;
    }
    entries = next;
    for (const field of fields) {
      const select = $(field), previous = select.value;
      const values = vocabulary(field);
      select.replaceChildren(new Option(field === 'methods' ? 'Alle Methoden' : 'Alle Erkrankungen',''));
      values.forEach(value => select.add(new Option(value,value)));
      select.value = values.includes(previous) ? previous : '';
      $(field === 'methods' ? 'method-options' : 'disease-options').replaceChildren(...values.map(value => new Option(value,value)));
    }
    $('retry').hidden = true;
    render();
    const id = new URLSearchParams(location.search).get('entry');
    if (id !== null && !$('comments-dialog').open) {
      const entry = entries.find(item => String(item.number) === id);
      if (entry) openComments(entry);
      else $('entry-status').textContent = 'Dieser Beitrag ist im ASH-Archiv nicht verfügbar.';
    }
  } catch {
    $('status').textContent = 'Beiträge konnten nicht geladen werden. Bitte erneut versuchen.';
    $('retry').hidden = false;
  }
}
function account() {
  $('form').hidden = !session() || editorMode !== 'add';
  $('login').hidden = Boolean(session());
  $('logout').hidden = !session();
  $('manage').hidden = Boolean(session());
  render();
}
function forget() {
  sessionStorage.removeItem(sessionKey);
  localStorage.removeItem(sessionKey);
  account();
}
async function auth(action, body = {}) {
  const token = session();
  return request('/functions/v1/update-archive-api',{method:'POST',headers:{...headers,...(token ? {'x-archive-token':token} : {})},body:JSON.stringify({action,...body})});
}
function setComments(rows) {
  commentRevision++;
  comments = rows;
  commentsLoaded = true;
  $('comment-load-status').hidden = true;
  render();
}

async function loadComments() {
  const revision = ++commentRevision;
  const token = session();
  const result = await auth('ash-comments-list');
  if (revision !== commentRevision || session() !== token) return;
  verifiedCommentSession = result.is_admin ? token : '';
  if (token && !result.is_admin) forget();
  setComments(result.comments);
}

async function writeComment(action, payload) {
  try {
    return await auth(action,{...payload,archive:'ash2026'});
  } catch (error) {
    if (error.status === 401) { verifiedCommentSession = ''; forget(); }
    throw error;
  }
}

async function openComments(entry) {
  const dialog = $('comments-dialog');
  setEntryInAddressBar(entry.number);
  $('entry-status').textContent = '';
  if (!dialog.open || openCommentNumber !== entry.number) {
    $('discussion').replaceChildren(createDiscussion({
      id:entry.number, reference:'ASH 2026 · Abstract '+abstractLabel(entry), title:entry.title,
      sources:[entry.source,entry.supplementary_source].filter(Boolean), body:entry.summary
    }));
  }
  openCommentNumber = entry.number;
  $('comments-meta').textContent = 'Abstract '+abstractLabel(entry);
  $('comments-title').textContent = entry.title;
  $('comments-summary').textContent = entry.summary;
  $('comments-source').href = entry.source;
  const additional = $('comments-additional');
  additional.hidden = !entry.supplementary_source;
  if (entry.supplementary_source) additional.href = entry.supplementary_source;
  else additional.removeAttribute('href');
  $('comments-permalink').replaceChildren(copyEntryButton(entry.number));
  const root = $('comment-section');
  root.replaceChildren(node('p','Kommentare werden geladen …'));
  if (!dialog.open) dialog.showModal();
  try {
    await loadComments();
    if (!dialog.open || openCommentNumber !== entry.number) return;
    root.replaceChildren(createCommentSection({
      entryId:entry.number, getComments:()=>comments, setComments,
      isAdmin:()=>Boolean(session() && session() === verifiedCommentSession),
      api:writeComment, reload:loadComments
    }));
  } catch {
    if (!dialog.open || openCommentNumber !== entry.number) return;
    const retry = node('button','Erneut laden','text-button');
    retry.type = 'button';
    retry.onclick = () => openComments(entry);
    root.replaceChildren(node('p','Kommentare konnten nicht geladen werden.'), retry);
  }
}

$('comments-close').onclick = () => $('comments-dialog').close();
$('comments-dialog').addEventListener('close', () => {
  if ($('comments-dialog').open) return;
  setEntryInAddressBar(null);
  const trigger = document.querySelector('[data-comment-number="'+openCommentNumber+'"]');
  openCommentNumber = null;
  trigger?.focus({preventScroll:true});
});
function listInput(value,field) {
  const known = vocabulary(field);
  return [...new Set(value.split(',').map(item => item.trim()).filter(Boolean).map(item => known.find(tag => norm(tag) === norm(item)) || item))];
}
$('topic-filter').onchange = render;
$('search').oninput = render;
fields.forEach(field => $(field).onchange = render);
$('priority').onchange = render;
$('collection-filter').onchange = render;
$('sort').onchange = render;
$('reset').onclick = () => {
  $('topic-all').checked = true;
  ['search',...fields,'priority'].forEach(field => $(field).value = '');
  $('sort').value = defaultSort;
  $('collection-filter').value = 'all';
  render();
};
$('retry').onclick = refresh;
$('close').onclick = () => $('editor').close();
function openEditor(mode) {
  editorMode = mode;
  $('editor-title').textContent = mode === 'add' ? 'Beitrag hinzufügen' : 'Prioritäten bearbeiten';
  account();
  $('feedback').textContent = '';
  $('editor').showModal();
}
$('add').onclick = () => openEditor('add');
$('manage').onclick = () => openEditor('priority');
$('login').onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const password = $('login').elements.password;
    const result = await auth('login',{password:password.value,remember:false});
    sessionStorage.setItem(sessionKey,result.token);
    password.value = '';
    account();
    $('feedback').textContent = '';
    if (editorMode === 'priority') {
      $('editor').close();
      $('priority-feedback').textContent = 'Angemeldet. Prioritäten direkt am Beitrag bearbeiten.';
    }
  } catch(error) { $('feedback').textContent = error.message; }
  finally {button.disabled = false;}
};
$('logout').onclick = async () => {
  try { await auth('logout'); forget(); }
  catch(error) { if(error.status === 401) forget(); else $('status').textContent = 'Abmeldung fehlgeschlagen. Bitte erneut versuchen.'; }
};
$('form').onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  const entry = Object.fromEntries(new FormData($('form')));
  try {
    for (const field of fields) {
      entry[field] = listInput(entry[field],field);
      if (!entry[field].length || entry[field].length > 20) throw new Error('Bitte je Kategorie 1 bis 20 Begriffe eingeben.');
    }
    entry.number = Number(entry.number);
    entry.collections = $('form').elements.collection.checked ? [collectionSlug] : [];
    delete entry.collection;
    await request('/rest/v1/rpc/ash2026_add',{method:'POST',body:JSON.stringify({session_token:session(),entry})});
    $('form').reset();
    $('editor').close();
    $('topic-all').checked = true;
    [...fields,'search','priority'].forEach(field => $(field).value = '');
    $('collection-filter').value = 'all';
    await refresh();
  } catch(error) {
    if (error.code === '42501') forget();
    $('feedback').textContent = error.code === '23505' ? 'Diese Abstractnummer ist bereits gespeichert.' : error.message;
  } finally {button.disabled = false;}
};
account();
refresh();
loadComments().catch(() => { if (!commentsLoaded) $('comment-load-status').hidden = false; });

