const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const site='http://127.0.0.1:48731', paid=site+'/?utm_source=facebook&utm_medium=paid_social';
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 const ctx=await browser.newContext();
 const events=[];
 await ctx.route('https://connect.facebook.net/**', r=>r.fulfill({contentType:'application/javascript',body:"for(const args of fbq.queue){if(args[0]==='track') console.log('META_TEST '+JSON.stringify(Array.from(args)));}"}));
 await ctx.route('https://tally.so/**',r=>r.fulfill({contentType:'text/html',body:'<title>Offline Tally</title>'}));
 const page=await ctx.newPage();
 page.on('console',m=>{if(m.text().startsWith('META_TEST '))events.push(JSON.parse(m.text().slice(10)));});
 await page.goto(paid);
 await page.getByRole('button',{name:'Decline Meta'}).click();
 await page.reload();
 assert.equal(await page.evaluate(()=>typeof window.fbq),'undefined');
 await page.getByRole('button',{name:'Ad choices'}).click();
 await page.getByRole('button',{name:'Allow Meta'}).click();
 await page.waitForFunction(()=>window.fbq);
 for(const [form,id] of [['lifenook','9NOGxX'],['business','WJP9QR']]){
   const leads=()=>events.filter(e=>e[1]==='Lead');
   const before=leads().length;
   async function open(){await page.goto(paid);await page.locator('a[href="/signup/?form='+form+'&via=meta"]').first().click();await page.frameLocator('#signup-frame').locator('title').waitFor({state:'attached'});}
   async function completion(formId){const frame=page.frames().find(f=>f.url().startsWith('https://tally.so/embed/'));await frame.evaluate(id=>{const msg={event:'Tally.FormSubmitted',payload:{formId:id,id:'test-only',fields:['private answer']}};parent.postMessage(msg,'*');parent.postMessage(msg,'*')},formId);}
   await open();assert.equal(await page.locator('#share-lead').isChecked(),false);
   await completion(id);await page.locator('#share-lead:disabled').waitFor({state:'attached'});assert.equal(leads().length,before);
   await open();await page.locator('#share-lead').check();await completion('wrong-form');await page.goto(site+'/confirmed/');assert.equal(leads().length,before);
   await open();await page.locator('#share-lead').check();await completion(id);await page.waitForURL(site+'/confirmed/');await page.waitForLoadState('networkidle');
   assert.deepEqual(leads().slice(before),[['track','Lead',{content_name:form+'_waitlist'}]]);
   await page.reload();await page.waitForLoadState('networkidle');assert.equal(leads().length,before+1);
 }
 console.log('PASS denial, abandonment, missing signup consent, wrong form, double completion and confirmation refresh. One Lead per waitlist.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
