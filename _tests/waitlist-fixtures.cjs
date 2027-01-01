// Static, local QA only. Exercise the real wrapper with synthetic fields, not
// Tally's editor or its server-side validation. No submit action or data sent.
const {assert,base,engines,launch,session}=require('./audit-browser.cjs');
const forms={life:['lifenook','9NOGxX'],shop:['business','WJP9QR']};
async function check(browser,width,product){
  const [key,id]=forms[product];
  const direct='https://tally.so/r/'+id;
  let loads=0;
  const mock=async (r,u)=>{
    if(u.origin!=='https://tally.so'||u.pathname!=='/embed/'+id)return false;
    loads++;
    // A provider may deliver a blank frame even on a successful GET.
    if(loads===2){
      await r.fulfill({contentType:'text/html',body:'<!doctype html><title>Empty fixture</title>'});
      return true;
    }
    await r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Local test</title>'+
      '<form><label>Name<input required name="person"></label>'+
      (product==='shop'?'<label>Business name<input name="business" required></label>':'')+
      '<label>Email<input required type=email name="email"></label></form></html>'});
    return true;
  };
  const {page:p,go,click,errors}=await session(browser,width,{reducedMotion:'reduce'},mock);
  try{
    await go('');
    await click('#tour > summary');
    await click('[data-product-choice='+product+']');
    assert.equal(loads,0);
    await click('.choice:not([hidden]) .card-join');
    await p.waitForURL(base+'signup/?form='+key);
    const frame=p.frameLocator('#signup-frame'), person=frame.locator('[name=person]');
    await person.waitFor();
    assert.equal(await p.locator('#direct').getAttribute('href'),direct);
    assert.equal(await p.locator('#signup-frame').getAttribute('referrerpolicy'),'no-referrer');
    assert.equal(await person.evaluate(e=>e.ownerDocument.referrer),'');
    const valid=()=>frame.locator('form').evaluate(f=>f.checkValidity());
    assert.equal(await valid(),false);
    await person.fill('QA');
    await frame.locator('[name=email]').fill('invalid');
    if(product==='shop')await frame.locator('[name=business]').fill('Fictional shop');
    assert.equal(await valid(),false);
    await frame.locator('[name=email]').fill('fixture@example.invalid');
    if(product==='shop'){
      await frame.locator('[name=business]').fill('');
      assert.equal(await valid(),false);
      await frame.locator('[name=business]').fill('Fictional shop');
    }
    assert.equal(await valid(),true);
    await person.fill('');
    assert.equal(await valid(),false);
    await person.fill('QA');
    await click('.palette');
    assert.equal(await person.inputValue(),'QA');
    assert.equal(await valid(),true);
    assert.equal(loads,1);
    await go('signup/?form='+key,true);
    await frame.locator('title').waitFor({state:'attached'});
    assert.equal(loads,2);
    assert.equal(await frame.locator('input').count(),0);
    const fallback=p.locator('#direct');
    assert.equal(await fallback.getAttribute('href'),direct);
    assert.equal(await fallback.getAttribute('rel'),'noreferrer');
    await fallback.focus();
    assert.ok(await fallback.evaluate(e=>e.matches(':focus')&&e.getBoundingClientRect().height>0));
    assert.deepEqual(errors,[]);
    console.log('PASS',browser.browserType().name(),width,key,'CTA, isolated mock constraints, no referrer, blank-frame fallback and draft across theme change');
  }finally{await p.close()}
}
(async()=>{
  assert(!process.argv.includes('--live'));
  for(const engine of engines){
    const b=await launch(engine);
    try{for(const w of [390,1440])for(const key of Object.keys(forms))await check(b,w,key)}
    finally{await b.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
