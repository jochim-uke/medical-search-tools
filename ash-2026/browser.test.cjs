const {chromium}=require('playwright');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,headless:true,args:['--no-sandbox']});
  try {
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const sample={priority:0,priority_version:0,diseases:['FL'],methods:['Bispezifischer Antikörper'],collections:[],summary:'Studienzusammenfassung',source:'https://onlineprogram.hematology.org/paper-details.aspx?pid=695631'};
    const rows=[{...sample,number:1,title:'Regulär',priority:3,created_at:'2026-11-04T10:00:00Z'},...Array.from({length:6},(_,i)=>({...sample,number:90001+i,abstract_code:'LBA-'+(i+1),title:'Late Breaker '+(i+1),created_at:'2026-12-07T16:00:00Z'})),{...sample,number:1922,title:'Modernes CAR-T · Zipid-cel (AZD0120)',methods:['CAR-T'],collections:['moderne-car-t-konstrukte'],created_at:'2026-12-01T10:00:00Z'}];
    const apiWrites=[];
    await page.route('https://tjjtemvclcgqmuhlnumr.supabase.co/**',async route=>{
      const request=route.request(),url=request.url();
      let body;
      if(url.includes('ash2026_set_priority')) {
        const data=request.postDataJSON();apiWrites.push(data);
        body={number:data.abstract_number,priority:data.new_priority,priority_version:1};
      } else body=url.includes('/ash2026_abstracts?')?rows:{comments:[],is_admin:true};
      await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
    });
    await page.route('https://archive.test/**',async route=>{
      const url=new URL(route.request().url());
      const filename=path.join(process.cwd(),url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
      try {await route.fulfill({body:await readFile(filename),contentType:filename.endsWith('.html')?'text/html':filename.endsWith('.css')?'text/css':'text/javascript'});} catch {await route.fulfill({status:404,body:''});}
    });
    await page.goto('https://archive.test/ash-2026/');
    await page.locator('.ash-card').first().waitFor();
    assert.equal(await page.locator('#sort').inputValue(),'newest');
    const collection = page.locator('#collection-filter');
    const cards = page.locator('.ash-card');
    assert.equal(await collection.inputValue(),'all');
    assert.equal(await cards.count(),8);
    await collection.selectOption('hide');
    assert.equal(await cards.count(),7);
    await collection.selectOption('only');
    assert.equal(await cards.count(),1);
    assert.equal(await cards.locator('small').innerText(),'Abstract #1922');
    await page.locator('#reset').click();
    assert.equal(await collection.inputValue(),'all');
    assert.equal(await cards.count(),8);
    await page.locator('#search').fill('Zipit-Cel');
    assert.equal(await cards.locator('small').innerText(),'Abstract #1922');
    await page.locator('#search').fill('');
    assert.equal(await page.locator('.ash-card small').first().innerText(),'Abstract LBA-1');
    assert.equal((await page.locator('body').innerText()).includes('#90001'),false);
    await page.locator('input[value="late-breaking"]').check({force:true});
    assert.equal(await page.locator('.ash-card').count(),6);
    await page.locator('#search').fill('LBA-2');
    assert.equal(await page.locator('.ash-card').count(),1);
    await page.locator('.open-entry').click();
    assert.equal(await page.locator('#comments-meta').innerText(),'Abstract LBA-2');
    assert.ok(page.url().includes('entry=90002'));
    await page.locator('#comments-close').click();
    await page.locator('#reset').click();
    await page.locator('#sort').selectOption('priority');
    assert.equal(await page.locator('.ash-card small').first().innerText(),'Abstract #1');
    await page.locator('#sort').selectOption('oldest');
    assert.equal(await page.locator('.ash-card small').first().innerText(),'Abstract #1');
    await page.locator('#reset').click();
    assert.equal(await page.locator('#sort').inputValue(),'newest');
    await page.locator('input[value="lymphome"]').check({force:true});
    assert.equal(await page.locator('.ash-card').count(),8); // LBA is an additional category
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(()=>sessionStorage.setItem('update-archive-token','a'.repeat(64)));
    await page.reload();await page.locator('[data-priority-button="90001:2"]').click();
    await page.locator('#priority-feedback').filter({hasText:'gespeichert'}).waitFor();
    assert.equal(apiWrites[0].abstract_number,90001);
    assert.ok((await page.locator('#priority-feedback').innerText()).startsWith('Abstract LBA-1:'));
    assert.deepEqual(errors,[]);
    console.log('PASS: desktop/mobile, all six LBA, search, filters, reset, all sorts, labels, comments/permalinks, integer priority RPC.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
