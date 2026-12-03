import {createCommentSection} from './comments.mjs';
import {copyEntryButton,entryLink,setEntryInAddressBar} from './entry-links.mjs?v=2';
import {createDiscussion} from './discussion.mjs';
import {sourceOptions,zoteroSaveUrl} from './zotero.mjs';
import {categories,normalize,plain,selectEntries,splitReport,makeDraft} from './core.mjs';
const API='https://tjjtemvclcgqmuhlnumr.supabase.co/functions/v1/update-archive-api';
const KEY='sb_publishable_ZYbal6vsT-gcmAHu-eugKw_h7Fif-1x';
const $=s=>document.querySelector(s), el=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
let token=sessionStorage.getItem('update-archive-token')||localStorage.getItem('update-archive-token')||'';
let isAdmin=false;
const zoteroCategory='Zotero-Bibliothek';
const clinicalCategory='Klinische Fragen';
let clinicalQuestions=[];
async function loadClinicalQuestions(){
  try{
    const response=await fetch('./questions/data.json',{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)return;
    clinicalQuestions=await response.json();
  }catch{ /* The main archive remains usable if the question index is unavailable. */ }
}
let visibleEntries=60, lastFilter='';
let data={entries:[],reports:[],comments:[],links:[]},category=location.hash==='#zotero'?zoteroCategory:'',activeId='',drafts=[],importReport=null,notesDirty=false;
async function api(action,body={}){
  let response;try{response=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:KEY,...(token?{'x-archive-token':token}:{})},body:JSON.stringify({action,...body})});}catch{throw new Error('Keine Verbindung. Bitte erneut versuchen; dein Eingabetext bleibt erhalten.');}
  const result=await response.json().catch(()=>({error:'Ungültige Serverantwort.'}));
  if(!response.ok){if(response.status===401&&action!=='login'){forget();render();}const error=new Error(result.error||'Die Anfrage ist fehlgeschlagen.');error.status=response.status;throw error;}return result;
}
function message(node,text,ok=false){node.textContent=text;node.classList.toggle('saved',ok);}
async function busy(button,work,status=$('#status')){button.disabled=true;try{await work();}catch(error){message(status.isConnected?status:$('#status'),error.message);}finally{button.disabled=false;}}
function button(label,handler,className='secondary'){const b=el('button',className,label);b.type='button';b.addEventListener('click',()=>handler(b));return b;}
function deleteEntryButton(entry,status){
  return button('Meldung löschen',b=>{
    const scope=entry.category===clinicalCategory?'Die kuratierte Themenseite bleibt über „Klinische Fragen“ erreichbar.':entry.category===zoteroCategory?'Die Publikation bleibt in deiner Zotero-Bibliothek.':'Der vollständige Wochenbericht bleibt lesbar.';
    if(!isAdmin||!window.confirm(`„${entry.title}“ endgültig löschen?\n\nDie Meldung, ihre Notiz und alle Kommentare werden gelöscht. ${scope}`))return;
    busy(b,async()=>{
      const result=await api('entry-delete',{id:entry.id,version:entry.version});
      if(result.ok!==true)throw new Error('Das Löschen konnte nicht bestätigt werden. Bitte das Archiv aktualisieren.');
      data.entries=data.entries.filter(e=>e.id!==entry.id);
      data.comments=data.comments.filter(c=>c.entry_id!==entry.id);
      data.links=data.links.filter(l=>l.entry_id!==entry.id);
      if(activeId===entry.id){
        notesDirty=false;
        activeId='';
        $('#detail').close();
        $('#detail-content').replaceChildren();
      }
      render();
      message($('#status'),`„${entry.title}“ wurde aus dem Archiv entfernt.`,true);
    },status);
  },'text-button delete-entry');
}
function zoteroButton(entry){
  if(entry.category===clinicalCategory){
    const a=link('Themenseite öffnen',entry.source_url);
    a.removeAttribute('target');
    return a;
  }
  const b=button('Zu Zotero hinzufügen',()=>openZotero(entry),'secondary zotero-button');
  b.disabled=!sourceOptions(entry).length;
  b.title=b.disabled?'Für diese Meldung fehlt ein Quellenlink.':'Originalquelle auswählen und in Zotero speichern';
  return b;
}
function openZotero(entry){
  const sources=sourceOptions(entry);if(!sources.length)return;
  const dialog=el('dialog','zotero-dialog');dialog.setAttribute('aria-labelledby','zotero-title');
  const heading=el('h2','','Zu Zotero hinzufügen');heading.id='zotero-title';
  const close=button('Schließen',()=>dialog.close(),'secondary');
  const label=el('label','','Quelle auswählen'),select=el('select');
  sources.forEach(source=>select.add(new Option(source.label+' · '+new URL(source.url).hostname,source.url)));
  label.append(select);const sourceLink=link('Originalquelle öffnen ↗',select.value);
  select.onchange=()=>sourceLink.href=select.value;
  const status=el('p');status.setAttribute('role','status');
  // Use a button: recent Connectors intercept zotero.org/save anchors and would save the archive page.
  const save=button('In Zotero speichern ↗',()=>{
    window.open(zoteroSaveUrl(select.value),'_blank','noopener,noreferrer');
    message(status,'Zotero wurde zum Speichern geöffnet. Falls nötig dort anmelden. Erst Zotero bestätigt, ob die Quelle gespeichert wurde.');
  });
  const actions=el('div','detail-tools');actions.append(save);
  if(navigator.share)actions.append(button('Teilen …',async()=>{
    try{await navigator.share({url:select.value});message(status,'Teilen-Menü geschlossen. Ob die Quelle gespeichert wurde, zeigt Zotero.');}
    catch(error){if(error.name!=='AbortError')message(status,'Teilen ist hier nicht verfügbar. Bitte „In Zotero speichern“ verwenden.');}
  }));
  dialog.append(heading,el('p','',entry.title),label,sourceLink,
    el('p','hint','Speichert die ausgewählte Originalquelle. Am iPhone: „Teilen …“ und Zotero auswählen. Für PDFs und vollständige Metadaten kannst du auch die Originalquelle mit dem Zotero Connector speichern.'),actions,status,close);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
}
function formatDate(date){return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(date));}
function link(label,url){const a=el('a','',label);try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))return el('span','',label);a.href=parsed.href;a.target='_blank';a.rel='noopener noreferrer';}catch{return el('span','',label);}return a;}
function rich(value){const container=el('div','rich-text');const re=/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*/g;let start=0;for(const match of value.matchAll(re)){container.append(document.createTextNode(value.slice(start,match.index)));container.append(match[3]?el('strong','',match[3]):link(match[1],match[2]));start=match.index+match[0].length;}container.append(document.createTextNode(value.slice(start)));return container;}
function entries(){return data.entries.map(e=>({...e,comments:data.comments.filter(c=>c.entry_id===e.id)}));}
function syncAccount(){ $('#admin-login').hidden=isAdmin;$('#import-open').hidden=!isAdmin;$('#logout').hidden=!isAdmin; }
async function load(){const next=await api('list');data=next;isAdmin=next.is_admin===true;if(!isAdmin&&token)forget();syncAccount();render();}
function forget(){token='';isAdmin=false;sessionStorage.removeItem('update-archive-token');localStorage.removeItem('update-archive-token');syncAccount();if(!$('#detail').open)$('#detail-content').replaceChildren();else{const author=$('#detail input[name="author"]');if(author?.readOnly){author.readOnly=false;author.value='';}$('#detail .delete-entry')?.remove();$('#detail').querySelectorAll('.priority-control button,.comment-actions button').forEach(b=>b.disabled=true);}}
$('#admin-login').onclick=()=>{message($('#login-status'),'');$('#login').showModal();$('#password').focus();};
$('#login-form').addEventListener('submit',event=>{event.preventDefault();busy(event.submitter,async()=>{message($('#login-status'),'Anmeldung wird geprüft …');const result=await api('login',{password:$('#password').value,remember:$('#remember').checked});token=result.token;sessionStorage.removeItem('update-archive-token');localStorage.removeItem('update-archive-token');($('#remember').checked?localStorage:sessionStorage).setItem('update-archive-token',token);$('#password').value='';await load();if(!isAdmin)throw new Error('Die Admin-Sitzung konnte nicht bestätigt werden. Bitte erneut anmelden.');$('#login').close();message($('#login-status'),'');message($('#status'),'Als Admin angemeldet.',true);},$('#login-status'));});
$('#show-password').onclick=()=>{const visible=$('#password').type==='password';$('#password').type=visible?'text':'password';$('#show-password').textContent=visible?'Ausblenden':'Anzeigen';$('#show-password').setAttribute('aria-pressed',String(visible));};
$('#logout').onclick=()=>busy($('#logout'),async()=>{try{await api('logout');}catch(error){if(error.status!==401)throw error;}forget();render();message($('#status'),'Admin abgemeldet. Du kannst das Archiv weiter lesen und kommentieren.',true);});
$('#refresh').onclick=()=>busy($('#refresh'),async()=>{await load();message($('#status'),'Archiv aktualisiert.',true);openLinkedEntry();});
function setCategory(value){
  category=value;
  if(value===zoteroCategory || location.hash==='#zotero'){
    const url=new URL(location.href);
    url.hash=value===zoteroCategory?'zotero':'';
    history.replaceState(null,'',url);
  }
}
window.addEventListener('hashchange',()=>{category=location.hash==='#zotero'?zoteroCategory:'';render();});
function entryDate(entry){
  const label=entry.category===clinicalCategory?'Kuratiert am':entry.category===zoteroCategory?'In Zotero seit':'Bericht vom';
  return label+' '+formatDate(entry.report_date);
}
function doiLink(entry){
  return entry.category===zoteroCategory && entry.source_url.startsWith('https://doi.org/');
}
function filters(){return {query:$('#search').value,category,tag:$('#tag-filter').value,sort:$('#sort').value,from:$('#from').value,to:$('#to').value,priority:$('#priority-filter').value,noted:$('#only-noted').checked};}
for(const id of ['search','tag-filter','sort','from','to','priority-filter','only-noted'])$('#'+id).addEventListener(id==='search'?'input':'change',render);
$('#reset').onclick=()=>{setCategory('');$('#search').value='';$('#tag-filter').value='';$('#from').value='';$('#to').value='';$('#priority-filter').value='all';$('#only-noted').checked=false;$('#sort').value='newest';render();};
function priorityControl(entry,status=$('#status')){
  if(!isAdmin){const value=el('span','priority-readonly',entry.priority?'+'.repeat(entry.priority):'Nicht priorisiert');value.setAttribute('aria-label','Admin-Priorität: '+(entry.priority||'keine'));return value;}
  const group=el('div','priority-control');group.setAttribute('role','group');group.setAttribute('aria-label','Priorität');
  for(let p=0;p<4;p++){const b=button(p?'+'.repeat(p):'–',b=>busy(b,async()=>{const result=await api('update',{id:entry.id,version:entry.version,priority:p});Object.assign(entry,result.entry);const stored=data.entries.find(e=>e.id===entry.id);Object.assign(stored,result.entry);render();group.querySelectorAll('button').forEach((n,i)=>n.setAttribute('aria-pressed',String(i===p)));},status),'');b.setAttribute('aria-pressed',String(entry.priority===p));b.setAttribute('aria-label',p?'Priorität '+p:'Keine Priorität');group.append(b);}return group;
}
function render(){
  const all=entries(),selectedTag=$('#tag-filter').value;
  const tags=[...new Set(all.flatMap(entry=>entry.tags||[]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de',{sensitivity:'base'}));
  $('#tag-filter').replaceChildren(new Option('Alle Schlagwörter',''),...tags.map(tag=>new Option(tag,tag)));
  $('#tag-filter').value=tags.includes(selectedTag)?selectedTag:'';
  const f=filters(),shown=selectEntries(all,f);$('#entry-count').textContent=all.length;$('#report-count').textContent=data.reports.length;$('#noted-count').textContent=all.filter(e=>e.notes.trim()||e.comments.length).length;
  $('#interest-help').hidden=f.sort!=='interest';$('#result-count').textContent=`${shown.length} von ${all.length} Meldungen`;
  $('#categories').replaceChildren();for(const cat of ['',clinicalCategory,...categories,zoteroCategory]){const count=all.filter(e=>cat?e.category===cat:e.category!==zoteroCategory).length;const b=button(`${cat||'Alle Updates'} · ${count}`,()=>{setCategory(cat);render();},'chip'+(category===cat?' active':''));b.setAttribute('aria-pressed',String(category===cat));$('#categories').append(b);}
  $('#results').replaceChildren();if(!shown.length){$('#results').append(el('div','empty',category===zoteroCategory&&!all.some(e=>e.category===zoteroCategory)?'Die Zotero-Bibliothek enthält noch keine archivierten Publikationen.':all.length?'Keine passenden Meldungen. Ändere den Suchtext oder die Filter.':'Noch keine Meldungen. Füge deinen ersten Wochenbericht hinzu.'));return;}
  const filterKey=JSON.stringify(f);
  if(lastFilter!==filterKey){visibleEntries=60;lastFilter=filterKey;}
  for(const entry of shown.slice(0,visibleEntries)){
    const card=el('article','entry');card.dataset.priority=entry.priority;const main=el('div'),meta=el('div','meta');meta.append(el('span','badge',entry.category),el('span','',entryDate(entry)));
    const open=()=>openEntry(entry.id);
    const h=el('h3');h.append(entryLink(entry.title,entry.id,open,'open-entry'));main.append(meta,h,el('p','excerpt',plain(entry.body).slice(0,260)+(plain(entry.body).length>260?' …':'')));
    const tags=el('div','tags');entry.tags.forEach(t=>tags.append(el('span','tag',t)));main.append(tags);
    const terms=normalize(f.query).split(/\s+/).filter(Boolean),noteHit=[entry.notes,...entry.comments.map(c=>`${c.author||''}: ${c.body}`)].find(t=>terms.length&&terms.some(q=>normalize(t).includes(q)));
    if(noteHit)main.append(el('p','search-match','Notiz / Kommentar: '+noteHit.slice(0,300)));
    const bottom=el('div','entry-bottom');bottom.append(entryLink('Lesen & kommentieren →',entry.id,open,'text-button'),zoteroButton(entry),el('span','',`${entry.comments.length} Kommentare`),el('span','',`${entry.clicks} Aufruftage`));if(entry.notes.trim())bottom.append(el('span','','Notiz vorhanden'));if(doiLink(entry))bottom.append(link('DOI öffnen ↗',entry.source_url));main.append(bottom);
    if(isAdmin){
      const deleteStatus=el('p');
      deleteStatus.setAttribute('role','status');
      bottom.append(deleteEntryButton(entry,deleteStatus));
      main.append(deleteStatus);
    }
    const side=el('div');side.append(el('p','priority-caption','Admin-Priorität'),priorityControl(entry));card.append(main,side);$('#results').append(card);
  }
  if(shown.length>visibleEntries)$('#results').append(button('Weitere Meldungen anzeigen',()=>{visibleEntries+=60;render();},'secondary'));
}
function openLinkedEntry(){
  const id=new URLSearchParams(location.search).get('entry');
  if(id!==null&&!$('#detail').open)openEntry(id);
}
async function openEntry(id){
  if(!data.entries.some(entry=>entry.id===id)){
    message($('#status'),'Dieser Eintrag ist nicht mehr im Archiv verfügbar. Du kannst nach dem Titel oder der DOI suchen.');
    return;
  }
  setEntryInAddressBar(id);
  activeId=id;notesDirty=false;drawDetail();$('#detail').showModal();
  try{const result=await api('visit',{id});const entry=data.entries.find(e=>e.id===id);if(entry){entry.clicks=result.clicks;render();}}catch(error){if(activeId===id&&$('#detail').open)message($('#detail-status'),error.message);}
}
function drawDetail(){
  const entry=data.entries.find(e=>e.id===activeId);if(!entry)return;const root=$('#detail-content');root.replaceChildren();const status=el('p');status.id='detail-status';status.setAttribute('role','status');
  const meta=el('div','meta');meta.append(el('span','badge',entry.category),el('span','',entryDate(entry)));root.append(meta,el('h2','detail-title',entry.title));
  const tools=el('div','detail-tools');tools.append(priorityControl(entry,status),copyEntryButton(entry.id),zoteroButton(entry));if(entry.source_url&&entry.category!==clinicalCategory)tools.append(link(doiLink(entry)?'DOI öffnen ↗':'Originalquelle öffnen ↗',entry.source_url));root.append(tools,rich(entry.body),status);
  root.append(createDiscussion({
    id:entry.id, reference:'Hämatologie-Update-Archiv · '+entry.category, title:entry.title,
    sources:sourceOptions(entry).slice(0,2).map(source=>source.url), body:entry.body
  }));
  const related=clinicalQuestions.filter(question=>question.entryId!==entry.id&&question.studies.some(study=>study.archiveEntries.some(source=>source.id===entry.id)));
  if(related.length){
    const section=el('section','detail-section');section.append(el('h3','','Klinische Einordnung'));
    for(const question of related){
      const a=el('a','',question.title);a.href='questions/?frage='+encodeURIComponent(question.slug);section.append(a);
    }
    root.append(section);
  }
  if(isAdmin)tools.append(deleteEntryButton(entry,status));
  const reportSection=el('section','detail-section');reportSection.append(el('h3','','In diesen Wochenberichten'));for(const rel of data.links.filter(l=>l.entry_id===entry.id)){const report=data.reports.find(r=>r.id===rel.report_id);if(report){const details=el('details','report-item');details.append(el('summary','',`${formatDate(report.report_date)} · ${report.title}`),rich(report.body));reportSection.append(details);}}if(reportSection.children.length>1)root.append(reportSection);
  if(isAdmin){const notes=el('section','detail-section'),label=el('label','','Admin-Notiz'),textarea=el('textarea');textarea.rows=5;textarea.maxLength=40000;textarea.value=entry.notes;textarea.placeholder='Was möchte ich zu dieser Meldung festhalten?';label.append(textarea);textarea.oninput=()=>notesDirty=textarea.value!==entry.notes;
    notes.append(label,el('p','hint','Diese Notiz ist öffentlich sichtbar.'),button('Notiz speichern',b=>busy(b,async()=>{const result=await api('update',{id:entry.id,version:entry.version,notes:textarea.value});Object.assign(entry,result.entry);notesDirty=false;render();message(status,'Notiz gespeichert.',true);},status)));root.append(notes);
  }else if(entry.notes.trim()){const notes=el('section','detail-section');notes.append(el('h3','','Admin-Notiz'),rich(entry.notes));root.append(notes);}
  root.append(createCommentSection({
    entryId:entry.id, getComments:()=>data.comments, isAdmin:()=>isAdmin, api,
    setComments:comments=>{ data.comments=comments; render(); },
    reload:load
  }));
}
function closeDialog(dialog){if(dialog.id==='detail'&&notesDirty&&!confirm('Die Notiz wurde noch nicht gespeichert. Trotzdem schließen?'))return;dialog.close();if(dialog.id==='detail')notesDirty=false;}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>closeDialog(document.getElementById(b.dataset.close)));
$('#detail').addEventListener('cancel',event=>{event.preventDefault();closeDialog($('#detail'));});
$('#detail').addEventListener('close',()=>{if(!$('#detail').open)setEntryInAddressBar(null);});
window.addEventListener('beforeunload',event=>{if(notesDirty){event.preventDefault();event.returnValue='';}});
$('#reports-open').onclick=()=>{const root=$('#reports-list');root.replaceChildren();for(const r of [...data.reports].sort((a,b)=>b.report_date.localeCompare(a.report_date))){const details=el('details','report-item');details.append(el('summary','',`${formatDate(r.report_date)} · ${r.title}`),rich(r.body));root.append(details);}$('#reports-dialog').showModal();};
$('#import-open').onclick=()=>{$('#import-dialog').showModal();if(!$('#import-date').value)$('#import-date').value=new Date().toLocaleDateString('sv-SE');};
$('#import-form').onsubmit=event=>{event.preventDefault();importReport={title:$('#import-title').value,report_date:$('#import-date').value,body:$('#import-body').value};drafts=splitReport(importReport.body);$('#import-review').hidden=false;renderDrafts();message($('#import-status'),`${drafts.length} Abschnitte erkannt. Bitte prüfen – Einleitung und Schluss können abgewählt werden.`);};
function field(label,value,onChange,kind='input'){const l=el('label','',label),input=el(kind);input.value=value;if(kind==='textarea')input.rows=5;input.addEventListener('input',()=>onChange(input.value));l.append(input);return l;}
function renderDrafts(){const root=$('#import-drafts');root.replaceChildren();drafts.forEach((draft,index)=>{const card=el('div','draft'),top=el('label','check'),check=el('input');check.type='checkbox';check.checked=draft.selected;check.onchange=()=>draft.selected=check.checked;top.append(check,document.createTextNode(`Meldung ${index+1} übernehmen`));const catLabel=el('label','','Kategorie'),select=el('select');categories.forEach(c=>{const option=el('option','',c);option.value=c;select.append(option);});select.value=draft.category;select.onchange=()=>draft.category=select.value;catLabel.append(select);
    card.append(top,field('Titel',draft.title,v=>draft.title=v),catLabel,field('Inhalt',draft.body,v=>draft.body=v,'textarea'),field('Originalquelle (Link)',draft.source_url,v=>draft.source_url=v),field('Schlagwörter, durch Komma getrennt',draft.tags.join(', '),v=>draft.tags=v.split(',').map(x=>x.trim()).filter(Boolean)));root.append(card);});}
$('#add-draft').onclick=()=>{drafts.push(makeDraft());renderDrafts();};
$('#save-import').onclick=()=>busy($('#save-import'),async()=>{if(!importReport)throw new Error('Bitte zuerst den Bericht vorbereiten.');if(importReport.body!==$('#import-body').value||importReport.title!==$('#import-title').value||importReport.report_date!==$('#import-date').value)throw new Error('Der Bericht wurde geändert. Bitte die Meldungen erneut vorbereiten.');const selected=drafts.filter(d=>d.selected);if(!selected.length)throw new Error('Bitte mindestens eine Meldung auswählen.');const result=await api('import',{report:importReport,entries:selected});await load();message($('#import-status'),`Gespeichert: ${result.added} neue Meldungen. Bereits vorhandene Einträge wurden mit dem Bericht verknüpft.`,true);$('#import-review').hidden=true;$('#import-form').reset();drafts=[];importReport=null;},$('#import-status'));
$('#login-form button[type="submit"]').disabled=false;
Promise.all([load(),loadClinicalQuestions()]).then(()=>{
  message($('#status'),'');
  openLinkedEntry();
}).catch(error=>message($('#status'),error.message));
if('serviceWorker' in navigator)navigator.serviceWorker.register('../service-worker.js',{updateViaCache:'none'}).catch(()=>{});
