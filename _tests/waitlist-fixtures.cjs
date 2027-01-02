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
    await r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Local test</title><style>label{display:block;padding:8px}input{max-width:100%}</style>'+
      '<form><label>First name<input required name="first"></label><label>Email address<input required type=email name="email"></label>'+
      (product==='shop'?'<label>What do you sell or do?<input placeholder="I sell loaded teas." required maxlength="160" name="intro"></label>':'')+
      '<label><input type=checkbox name="testing">Early testing</label></form></html>'});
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
    const frame=p.frameLocator('#signup-frame'), email=frame.locator('[name=email]');
    const testing=frame.locator('[name=testing]'), intro=frame.locator('[name=intro]'), first=frame.locator('[name=first]');
    await email.waitFor();
    assert.equal(await p.locator('#direct').getAttribute('href'),direct);
    assert.equal(await p.locator('#signup-frame').getAttribute('referrerpolicy'),'no-referrer');
    assert.equal(await email.evaluate(e=>e.ownerDocument.referrer),'');
    assert.equal(await frame.locator('input:required').count(),product==='shop'?3:2);
    assert.equal(await intro.count(),product==='shop'?1:0);
    assert.equal(await testing.isChecked(),false);
    const valid=()=>frame.locator('form').evaluate(f=>f.checkValidity());
    assert.equal(await valid(),false);
    await first.fill('QA');
    if(product==='shop'){
      assert.equal(await intro.getAttribute('maxlength'),'160');
      await intro.fill('I sell handmade mugs.');
    }
    await email.fill('invalid');
    assert.equal(await valid(),false);
    await email.fill('fixture@example.invalid');
    assert.equal(await valid(),true);
    await first.fill('');
    assert.equal(await valid(),false);
    await first.fill('QA');
    if(product==='shop'){
      await intro.fill('');
      assert.equal(await valid(),false);
      await intro.fill('I sell handmade mugs.');
    }
    await testing.press('Space');
    assert.equal(await testing.isChecked(),true);
    assert.equal(await valid(),true);
    await click('.palette');
    assert.equal(await email.inputValue(),'fixture@example.invalid');
    assert.equal(await testing.isChecked(),true);
    assert.equal(await first.inputValue(),'QA');
    if(product==='shop')assert.equal(await intro.inputValue(),'I sell handmade mugs.');
    assert.equal(await valid(),true);
    assert.equal(loads,1);
    await go('signup/?form='+key,true);
    await frame.locator('title').waitFor({state:'attached'});
    assert.equal(loads,2);
    assert.equal(await frame.locator('input').count(),0);
    const fallback=p.locator('#direct');
    assert.equal(await fallback.getAttribute('href'),direct);
    assert.equal(await fallback.getAttribute('rel'),'noopener noreferrer');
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
