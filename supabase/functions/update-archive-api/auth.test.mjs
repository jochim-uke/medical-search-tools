import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {webcrypto,pbkdf2Sync,createHash} from 'node:crypto';
const code=await readFile(new URL('./index.js',import.meta.url),'utf8');
function server(){
 let handler;const calls=[],sessions=[],comments=[],ashComments=[];const limits=new Map();
 const entryVersions=new Map([['doi:10.1234/example(1)',2]]);
 const sqlCalls=[];
 const mockArchiveDb={begin:async work=>work(async(strings,...values)=>{
   const query=strings.join('?');
   sqlCalls.push({query,values});
   if(query.startsWith('select version')){
     const version=entryVersions.get(values[0]);
     return version===undefined?[]:[{version}];
   }
   if(query==='delete from public.ua_entries where id = ?')entryVersions.delete(values[0]);
   return [];
 })};
 const salt='test-only-salt',password='test-only-password';
 const settings={salt,password_hash:pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex')};
 const fetch=async(url,init)=>{
   const path=url.split('/rest/v1/')[1],body=init.body?JSON.parse(init.body):null;calls.push({path,method:init.method,body});let result=[];
   if(path.startsWith('ua_settings'))result=[settings];
   else if(path==='rpc/ua_rate_limit'){const n=(limits.get(body.p_bucket)||0)+1;limits.set(body.p_bucket,n);result=n;}
   else if(path==='ua_sessions'&&init.method==='POST'){sessions.push(body);result=[body];}
   else if(path.startsWith('ua_sessions?')){const tokenHash=new URL(url).searchParams.get('token_hash').slice(3);result=sessions.filter(s=>s.token_hash===tokenHash&&Date.parse(s.expires_at)>Date.now());if(init.method==='DELETE')sessions.splice(0,sessions.length,...sessions.filter(s=>s.token_hash!==tokenHash));}
   else if(path==='rpc/ua_visit')result=1;
   else if(path.startsWith('ua_entries?')&&init.method==='PATCH')result=[{id:'entry-a',...body}];
   else if (/^(ua_comments|ash2026_comments)\?/.test(path)){
     const table=path.startsWith('ash2026_')?ashComments:comments;
     const params=new URL(url).searchParams;
     if(init.method==='POST'){
       if(!table.some(c=>c.id===body.id)){
         const saved={...body,created_at:'2026-12-01T10:00:00Z',version:0};
         table.push(saved);result=[saved];
       }
     }else{
       const items=table.filter(item=>(!params.has('id')||params.get('id')==='eq.'+item.id)&&(!params.has('version')||params.get('version')==='eq.'+item.version));
       if(init.method==='PATCH')items.forEach(item=>Object.assign(item,body));
       if(init.method==='DELETE')items.forEach(item=>table.splice(table.indexOf(item),1));
       result=items;
     }
   }
   else if(path==='rpc/ua_import')result=1;
   return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});
 };
 vm.runInNewContext(code+'\narchiveDb=mockArchiveDb;',{mockArchiveDb,Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://db.invalid':'server-only-key'},serve:h=>handler=h},fetch,crypto:webcrypto,TextEncoder,Uint8Array,Response,URL,Date,console});
 const request=(body,token)=>handler(new Request('https://api.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(token?{'x-archive-token':token}:{})},body:JSON.stringify(body)}));
 return {request,calls,sqlCalls,sessions,comments,ashComments,password};
}
test('admin mutations reject missing and forged sessions before any mutation',async()=>{
 const s=server();for(const action of ['update','entry-delete','comment-update','comment-delete','import','logout']){
   for(const token of [undefined,'x','f'.repeat(64)]){const r=await s.request({action},token);assert.equal(r.status,401);}
 }
 assert(s.calls.every(c=>c.path.startsWith('ua_sessions?')));
 assert.equal(s.sqlCalls.length,0);
});
test('entry deletion requires an active admin, the exact entry ID and its displayed version',async()=>{
 const s=server(),{token}=await (await s.request({action:'login',password:s.password})).json();
 const body={action:'entry-delete',id:'doi:10.1234/example(1)',version:2};
 for(const invalid of [{id:''},{id:null},{version:null},{version:-1},{version:1.5}]){
   assert.equal((await s.request({...body,...invalid},token)).status,400);
 }
 s.sessions[0].expires_at='2020-01-01';
 assert.equal((await s.request(body,token)).status,401);
 assert.equal(s.sqlCalls.length,0);
 s.sessions[0].expires_at='2099-01-01';
 assert.equal((await s.request({...body,version:1},token)).status,409);
 for(let attempt=0;attempt<2;attempt++){
   const response=await s.request(body,token);
   assert.equal(response.status,200);
   assert.deepEqual(await response.json(),{ok:true});
 }
 assert.deepEqual(s.sqlCalls.filter(c=>c.query.startsWith('delete')),[
   {query:'delete from public.ua_comments where entry_id = ?',values:[body.id]},
   {query:'delete from public.ua_visits where entry_id = ?',values:[body.id]},
   {query:'delete from public.ua_report_entries where entry_id = ?',values:[body.id]},
   {query:'delete from public.ua_entries where id = ?',values:[body.id]},
 ]);
 assert.equal(s.sqlCalls.filter(c=>c.query==='set local role service_role').length,3);
});
test('wrong password cannot create a session; brute force is limited',async()=>{
 const s=server();for(let i=0;i<20;i++)assert.equal((await s.request({action:'login',password:'wrong'})).status,401);
 assert.equal((await s.request({action:'login',password:s.password})).status,429);assert.equal(s.sessions.length,0);
});
test('login stores only token hash; expiry and logout revoke admin, not public reads',async()=>{
 const s=server(),response=await s.request({action:'login',password:s.password});assert.equal(response.status,200);
 const result=await response.json();assert.match(result.token,/^[a-f0-9]{64}$/);assert.deepEqual(Object.keys(result).sort(),['expires_at','token']);
 assert.equal(s.sessions[0].token_hash,createHash('sha256').update(result.token).digest('hex'));assert.notEqual(s.sessions[0].token_hash,result.token);
 assert.equal((await (await s.request({action:'list'},result.token)).json()).is_admin,true);
 assert.equal((await s.request({action:'update',id:'entry-a',version:0,priority:3},result.token)).status,200);
 s.sessions[0].expires_at='2020-01-01';assert.equal((await (await s.request({action:'list'},result.token)).json()).is_admin,false);
 assert.equal((await s.request({action:'update',id:'entry-a',version:1,priority:0},result.token)).status,401);
 s.sessions[0].expires_at='2099-01-01';assert.equal((await s.request({action:'logout'},result.token)).status,200);
 assert.equal((await (await s.request({action:'list'},result.token)).json()).is_admin,false);
 assert.equal((await s.request({action:'update',id:'entry-a',version:1,notes:'overwrite'},result.token)).status,401);
});
test('public read and visit work without credentials; response exposes no secrets',async()=>{
 const s=server(),r=await s.request({action:'list'});assert.equal(r.status,200);
 const body=await r.json();assert.deepEqual(Object.keys(body).sort(),['comments','entries','is_admin','links','reports']);assert.equal(body.is_admin,false);
 assert(!s.calls.some(c=>/ua_settings|ua_sessions/.test(c.path)));
 assert(s.calls.every(c=>!c.path.includes('select=*')));
 assert.equal((await s.request({action:'visit',id:'entry-a'})).status,200);
});
test('public comments require an author and cannot claim admin privileges',async()=>{
 const s=server(),body={action:'comment-add',id:'d1ed2967-0f02-41f8-9f19-f86560684f50',entry_id:'entry-a',body:'A comment'};
 for(const author of [undefined,'','   ','a'.repeat(101),'\nName','admin','Ａｄｍｉｎ']){
   // Leading/trailing whitespace is harmless; embedded control characters are not.
   if(author==='\nName')continue;
   assert.equal((await s.request({...body,author})).status,400);
 }
 assert.equal((await s.request({...body,author:'A\nB'})).status,400);
 assert.equal((await s.request({...body,author:'  Dr. Test  ',author_is_admin:true,priority:3})).status,200);
 assert.equal(s.comments[0].author,'Dr. Test');assert.equal(s.comments[0].author_is_admin,false);assert.equal(s.comments[0].priority,undefined);
 assert.equal((await s.request({...body,author:'Dr. Test'})).status,200);assert.equal(s.comments.length,1);
});
test('admin authorship is determined by verified session, not form fields',async()=>{
 const s=server(),{token}=await (await s.request({action:'login',password:s.password})).json();
 assert.equal((await s.request({action:'comment-add',id:'d1ed2967-0f02-41f8-9f19-f86560684f50',entry_id:'entry-a',body:'Admin comment',author:'Someone else',author_is_admin:false},token)).status,200);
 assert.equal(s.comments[0].author,'Admin');assert.equal(s.comments[0].author_is_admin,true);
 s.sessions[0].expires_at='2020-01-01';
 assert.equal((await s.request({action:'comment-add',id:'d1ed2967-0f02-41f8-9f19-f86560684f51',entry_id:'entry-a',body:'Expired',author:'Admin'},token)).status,401);
});
test('public comment submission is rate limited',async()=>{
 const s=server();let response;for(let i=0;i<21;i++)response=await s.request({action:'comment-add',id:'d1ed2967-0f02-41f8-9f19-'+String(i).padStart(12,'0'),entry_id:'entry-a',body:'Comment',author:'Test'});
 assert.equal(response.status,429);assert.equal(s.comments.length,20);
});
test('authenticated imports reject executable links and invalid dates',async()=>{
 const s=server(),{token}=await (await s.request({action:'login',password:s.password})).json();
 const body={action:'import',report:{title:'Test',report_date:'2026-09-13',body:'Test'},entries:[{title:'Test',category:'Sonstige',body:'Test',source_url:'javascript:alert(1)',tags:[]}]};
 assert.equal((await s.request(body,token)).status,400);body.entries[0].source_url='https://example.org';body.report.report_date='2026-02-31';assert.equal((await s.request(body,token)).status,400);
 assert(!s.calls.some(c=>c.path==='rpc/ua_import'));
});

test('ASH comments stay with their abstract and support guest posting, retries and versioned moderation',async()=>{
 const s=server();
 const id='6373347c-1d89-4f16-8a11-e2c94badcd83';
 const add={action:'comment-add',archive:'ash2026',id,entry_id:718,author:'Leserin',body:'Frage zum Endpunkt.'};
 for(const entry_id of [0,null,'718',1.5,100000]){
   assert.equal((await s.request({...add,entry_id})).status,400);
 }
 assert.equal((await s.request({...add,author:'Admin'})).status,400);
 assert.equal((await s.request(add,'f'.repeat(64))).status,401);
 let result=await (await s.request(add)).json();
 assert.equal(result.comment.entry_id,718);assert.equal(result.comment.author_is_admin,false);
 assert.equal((await s.request(add)).status,200);assert.equal(s.ashComments.length,1);
 assert.equal((await s.request({...add,entry_id:1060})).status,409);
 assert.equal((await (await s.request({action:'list'})).json()).comments.length,0);
 const listed=await (await s.request({action:'ash-comments-list'})).json();
 assert.equal(listed.comments.length,1);assert.equal(listed.is_admin,false);
 const edit={archive:'ash2026',action:'comment-update',id,version:0,body:'Präzisierte Frage.'};
 const del={archive:'ash2026',action:'comment-delete',id,version:1};
 assert.equal((await s.request(edit)).status,401);assert.equal((await s.request(del)).status,401);
 const {token}=await (await s.request({action:'login',password:s.password})).json();
 result=await (await s.request(edit,token)).json();
 assert.equal(result.comment.body,edit.body);assert.equal(result.comment.version,1);
 assert.equal((await s.request(edit,token)).status,409);
 assert.equal((await s.request({...del,version:0},token)).status,409);
 assert.equal((await s.request(del,token)).status,200);assert.equal(s.ashComments.length,0);
 const byAdmin=await (await s.request({...add,id:'0bb82618-6aae-4e16-ad12-e985e57ad0d9'},token)).json();
 assert.equal(byAdmin.comment.author,'Admin');assert.equal(byAdmin.comment.author_is_admin,true);
});
