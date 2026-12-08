import {copyEntryButton, entryLink, setEntryInAddressBar} from '../updates/entry-links.mjs';

const endpoint = 'https://tjjtemvclcgqmuhlnumr.supabase.co/rest/v1/study_pipeline_trials';
const publicKey = 'sb_publishable_ZYbal6vsT-gcmAHu-eugKw_h7Fif-1x';
const byId = id => document.getElementById(id);
const collator = new Intl.Collator('de', {numeric: true, sensitivity: 'base'});
const facets = {entity: 'entities', drug: 'drugs', group: 'drug_classes', company: 'manufacturers'};
const fields = ['q', ...Object.keys(facets), 'sort'];
const phases = ['III', 'II/III', 'II', 'Ib/II', 'I/II', 'Ib', 'I'];
const badges = {'Fachpublikation': 'paper', 'Kongressdaten': 'congress', 'Sponsor-Topline': 'topline'};
const dialog = byId('detail');
let studies = [];
let lastFocus;
let loaded = false;
let snapshot = false;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function normalize(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ß/g, 'ss').replace(/×/g, 'x').replace(/[‐‑‒–—−]/g, '-');
}

function dateLabel(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return [day, month, year].filter(Boolean).join('.');
}

function drugsOf(study) {
  return [...study.drugs, ...study.partners];
}

function terms(study) {
  return normalize([
    study.id, study.name, ...study.entities, ...drugsOf(study), ...study.drug_classes,
    ...study.manufacturers, ...study.keywords, study.sponsor, study.regimen, study.setting,
    study.design, study.endpoint, study.status, study.assessment, study.evidence,
    'Phase ' + study.phase, ...study.sources.map(source => source.label)
  ].join(' '));
}

function lastSource(study) {
  return study.sources.map(source => source.date || '').concat(study.registry_date || '').sort().at(-1);
}

function phaseOrder(study) {
  const index = phases.indexOf(study.phase);
  return index < 0 ? phases.length : index;
}

function compareStudies(a, b) {
  const mode = byId('sort').value;
  let order = 0;
  if (mode === 'phase') order = phaseOrder(a) - phaseOrder(b);
  else if (mode === 'recent') order = lastSource(b).localeCompare(lastSource(a));
  else if (mode === 'drug') order = collator.compare(drugsOf(a).join(', '), drugsOf(b).join(', '));
  else if (facets[mode]) order = collator.compare(a[facets[mode]].join(', '), b[facets[mode]].join(', '));
  return order || collator.compare(a.name, b.name) || collator.compare(a.id, b.id);
}

function options(parent, values) {
  for (const value of [...new Set(values)].sort(collator.compare)) parent.append(new Option(value, value));
}

function fillFilters() {
  for (const [id, key] of Object.entries(facets)) {
    const select = byId(id);
    if (id !== 'drug') {
      options(select, studies.flatMap(study => study[key]));
      continue;
    }
    const leads = new Set(studies.flatMap(study => study.drugs));
    for (const [label, values] of [
      ['Leitwirkstoffe', [...leads]],
      ['Kombinationspartner', studies.flatMap(study => study.partners).filter(value => !leads.has(value))]
    ]) {
      if (!values.length) continue;
      const group = el('optgroup');
      group.label = label;
      options(group, values);
      select.append(group);
    }
  }
}

function readFilters() {
  const params = new URLSearchParams(location.search);
  for (const id of fields) {
    const control = byId(id);
    const value = params.get(id) || '';
    if (id === 'q' || [...control.options].some(option => option.value === value)) control.value = value;
    else control.selectedIndex = 0;
  }
}

function writeFilters() {
  const url = new URL(location.href);
  for (const id of fields) {
    const value = byId(id).value;
    if (value && !(id === 'sort' && value === 'phase')) url.searchParams.set(id, value);
    else url.searchParams.delete(id);
  }
  history.replaceState(history.state, '', url);
}

function makeTable(matches) {
  const table = el('table', '', 'study-table');
  table.setAttribute('aria-label', 'Studienübersicht');
  const head = table.createTHead().insertRow();
  for (const label of ['Studie und Regime', 'Entität und Therapiesituation', 'Phase', 'Datenlage und Registerstatus']) {
    const th = el('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const study of matches) {
    const row = body.insertRow();
    const title = entryLink(study.name, study.id, () => openStudy(study), 'study-link');
    row.insertCell().append(title, el('span', study.regimen, 'sub'));
    row.insertCell().append(document.createTextNode(study.entities.join(' · ')), el('span', study.setting, 'sub'));
    row.insertCell().textContent = study.phase;
    row.insertCell().append(el('span', study.evidence, 'badge ' + (badges[study.evidence] || '')), el('span', study.status, 'sub'));
  }
  return table;
}

function render() {
  const words = normalize(byId('q').value.trim()).split(/\s+/).filter(Boolean);
  const matches = studies.filter(study => {
    return Object.entries(facets).every(([id, key]) => {
      const value = byId(id).value;
      return !value || (id === 'drug' ? drugsOf(study) : study[key]).includes(value);
    }) && words.every(word => study.searchText.includes(word));
  }).sort(compareStudies);
  const filtered = Boolean(words.length || Object.keys(facets).some(id => byId(id).value));
  byId('count').textContent = filtered ? matches.length + ' von ' + studies.length + ' Studien' : studies.length + ' Studien';
  byId('reset').hidden = !filtered;
  byId('catalog').replaceChildren(matches.length ? makeTable(matches) :
    el('p', filtered ? 'Keine Studie passt zu dieser Auswahl.' : 'Das Archiv enthält derzeit keine Studien.', 'empty'));
}

function externalLink(label, url, className) {
  const target = new URL(url);
  if (target.protocol !== 'https:') return el('span', label);
  const link = el('a', label, className);
  link.href = target.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function addSource(list, source) {
  const item = el('li');
  item.append(el('small', [source.kind, dateLabel(source.date)].filter(Boolean).join(' · ')),
    externalLink(source.label, source.url));
  if (source.note) item.append(el('p', source.note, 'secondary-text'));
  if (source.ash) {
    const link = el('a', 'Eintrag im ASH-Archiv ↗', 'archive-link');
    link.href = '../ash-2026/?entry=' + encodeURIComponent(source.ash);
    item.append(el('br'), link);
  }
  list.append(item);
}

function openStudy(study) {
  if (!dialog.open) lastFocus = document.activeElement;
  byId('study-id').textContent = study.id;
  const title = el('h2', study.name);
  title.id = 'study-title';
  const grid = el('dl', '', 'detail-grid');
  for (const [label, value] of [
    ['Entität', study.entities.join(' · ')], ['Therapiesituation', study.setting],
    ['Phase', study.phase], ['Datenlage', study.evidence],
    ['Leitwirkstoff', study.drugs.join(', ')], ['Medikamentengruppe', study.drug_classes.join(', ')],
    ['Hersteller / Entwickler des Leitwirkstoffs', study.manufacturers.join(' und ')], ['Studiensponsor', study.sponsor],
    ['Registerstatus', study.status], ['Redaktionell geprüft', dateLabel(study.reviewed_on)]
  ]) {
    const pair = el('div');
    pair.append(el('dt', label), el('dd', value));
    grid.append(pair);
  }
  const list = el('ul', '', 'sources');
  const sources = [...study.sources].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  for (const source of sources) addSource(list, source);
  addSource(list, {kind: 'Studienregister', date: study.registry_date,
    label: (study.id.startsWith('NCT') ? 'ClinicalTrials.gov' : 'EU-Studienregister CTIS') + ' · ' + study.id,
    url: study.registry_url});
  const share = el('div', '', 'share');
  share.append(copyEntryButton(study.id));
  byId('detail-content').replaceChildren(title, el('p', study.regimen, 'regimen'), grid,
    el('h3', 'Studiendesign'), el('p', study.design), el('h3', 'Primärer Endpunkt'), el('p', study.endpoint),
    el('h3', 'Ergebnisse und Einordnung'), el('p', study.assessment), el('h3', 'Originalquellen'), list, share);
  setEntryInAddressBar(study.id);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function notice(message) {
  byId('notice').textContent = message;
  byId('notice').hidden = !message;
}

async function liveStudies() {
  const rows = [];
  let cursor = '';
  for (;;) {
    const url = new URL(endpoint);
    url.searchParams.set('order', 'id.asc');
    url.searchParams.set('limit', '200');
    if (cursor) url.searchParams.set('id', 'gt.' + cursor);
    const response = await fetch(url, {headers: {apikey: publicKey}, cache: 'no-store', signal: AbortSignal.timeout(9000)});
    if (!response.ok) throw new Error('Datenbankantwort ' + response.status);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error('Ungültige Studienliste');
    rows.push(...page);
    if (page.length < 200) return rows;
    cursor = page.at(-1).id;
  }
}

async function init() {
  try {
    try {
      studies = await liveStudies();
    } catch {
      const response = await fetch('studies.json', {cache: 'no-cache'});
      if (!response.ok) throw new Error('Archivstand nicht verfügbar');
      studies = await response.json();
      snapshot = true;
    }
    for (const study of studies) study.searchText = terms(study);
    fillFilters();
    readFilters();
    loaded = true;
    const dates = studies.map(study => study.reviewed_on).sort();
    if (dates.length) {
      const range = dates[0] === dates.at(-1) ? dateLabel(dates[0]) : dateLabel(dates[0]) + ' – ' + dateLabel(dates.at(-1));
      byId('freshness').textContent = 'Redaktionell geprüft am ' + range;
    }
    if (snapshot) notice('Die Live-Daten sind gerade nicht erreichbar. Angezeigt wird der gespeicherte Archivstand.');
    render();
    const requested = new URLSearchParams(location.search).get('entry');
    if (requested) {
      const study = studies.find(item => item.id === requested);
      if (study) openStudy(study);
      else notice('Der verlinkte Studieneintrag wurde in diesem Archivstand nicht gefunden.');
    }
  } catch {
    byId('count').textContent = 'Archiv derzeit nicht erreichbar';
    const retry = el('button', 'Erneut laden');
    retry.addEventListener('click', () => location.reload());
    byId('catalog').replaceChildren(retry);
  }
}

function applyFilters() {
  if (!loaded) return;
  writeFilters();
  render();
}
byId('filters').addEventListener('submit', event => { event.preventDefault(); applyFilters(); });
byId('filters').addEventListener('input', applyFilters);
byId('sort').addEventListener('change', applyFilters);
byId('reset').addEventListener('click', () => { byId('filters').reset(); applyFilters(); byId('q').focus(); });
byId('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { setEntryInAddressBar(null); lastFocus?.focus(); });
init();
