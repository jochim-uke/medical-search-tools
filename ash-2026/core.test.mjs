import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isLateBreaking,abstractLabel,compareEntries,addedLabel,defaultSort} from './core.mjs';

const regular = {number:1, priority:3, created_at:'2026-11-04T10:00:00Z'};
const lba1 = {number:90001, abstract_code:'LBA-1',priority:0,created_at:'2026-12-07T16:00:00Z'};
const lba6 = {...lba1,number:90006,abstract_code:'LBA-6'};
const ordered = (rows,mode) => [...rows].sort((a,b)=>compareEntries(a,b,mode)).map(x=>x.number);

test('newest is default and uses insertion time, not priority or number',()=>{
  assert.equal(defaultSort,'newest');
  assert.deepEqual(ordered([regular,lba6,lba1]),[90001,90006,1]);
  assert.deepEqual(ordered([lba1,regular],'oldest'),[1,90001]);
});
test('old sort options remain and same-time imports are deterministic',()=>{
  assert.deepEqual(ordered([lba6,regular,lba1],'priority'),[1,90001,90006]);
  assert.deepEqual(ordered([lba6,regular,lba1],'number'),[1,90001,90006]);
  const lba10={...lba1,number:90010,abstract_code:'LBA-10'};
  assert.deepEqual(ordered([lba10,lba6,lba1]),[90001,90006,90010]);
});
test('missing and invalid dates sort last in both date modes',()=>{
  for (const mode of ['newest','oldest']) {
    assert.deepEqual(ordered([{number:2,created_at:'invalid'},lba1,{number:3}],mode),[90001,2,3]);
  }
  assert.equal(addedLabel({number:1}),'');
  assert.equal(addedLabel(lba1),'Hinzugefügt am 07.12.2026');
});
test('official LBA labels never expose internal keys and ordinary records remain ordinary',()=>{
  assert.equal(abstractLabel(lba1),'LBA-1');
  assert.equal(abstractLabel(regular),'#1');
  assert.equal(isLateBreaking({number:90001}),false);
  assert.equal(isLateBreaking({...regular,title:'LBA-1'}),false);
  assert.equal(isLateBreaking({...lba1,abstract_code:'LBA-01'}),false);
});
test('HTML default, reset, topic filter and all visible number references use helpers',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  assert.match(html,/value="newest" selected/);
  assert.match(html,/name="topic" value="late-breaking"/);
  assert.match(app,/topic === 'late-breaking'\) return isLateBreaking\(entry\)/);
  assert.match(app,/\$\('sort'\)\.value = defaultSort/);
  assert.doesNotMatch(app,/Abstract #'\+entry\.number/);
  assert.match(app,/abstract_number:entry.number/); // RPC identity unchanged
});
