const {fs,path,assert,out,engines,launch,session}=require('./audit-browser.cjs');
const {sample}=require('./paint-contrast.cjs');
const hero={
  galleryTitle:'#promise',
  products:'.switch button',status:'.hero .status',lead:'.hero .lead',join:'.hero .card-join',
  explore:'.hero .actions .plain',helper:'.hero .benefit',screens:'.hero [data-view]',
  caption:'.hero .screen-note',detail:'.hero .sample-note',enlarge:'#enlarge svg',
  theme:'#appearance svg',motion:'#motion svg',menu:'#menu-button svg'
};
const records=[],errors=[];
async function enterTour(p){
  if(!await p.locator('#tour').evaluate(e=>e.open))await p.locator('#tour>summary').click();
  await positionTour(p);
}
async function positionTour(p){
  // A dialog closing can return focus to the header after Playwright's click
  // resolves. Never compare pixels using geometry from a different scroll offset.
  await p.locator('#light-panel').waitFor({state:'hidden'});
  // The no-JS case cannot depend on in-page animation callbacks. Sample
  // geometry from the runner instead. Require two consecutive stable reads
  // and fail explicitly rather than hanging the rest of the release suite.
  const gallery=p.locator('.hero');
  let stable=0;
  for(let attempt=0;attempt<24;attempt++){
    const y=await gallery.evaluate(e=>{
      const top=e.getBoundingClientRect().top;
      if(Math.abs(top)>1)window.scrollTo({top:scrollY+top,behavior:'instant'});
      return top;
    });
    stable=Math.abs(y)<=1 ? stable+1 : 0;
    if(stable>=2)return;
    await new Promise(resolve=>setTimeout(resolve,32));
  }
  throw Error('Gallery did not settle before contrast capture');
}
async function headerSamples(p,reader,id){
  const offset=await p.evaluate(()=>scrollY);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  const first=await sample(p,reader,{headline:'#products h1 span',promise:'#products h1',direct:'#products .quick-link',sample:'#products .pill'},out,id+'-landing');
  if(!await p.evaluate(()=>document.documentElement.classList.contains('js'))){
    await p.evaluate(y=>window.scrollTo({top:y,behavior:'instant'}),offset);
    return first;
  }
  const look=p.locator('details.look>summary');
  const closed=await p.locator('details.look').evaluate(e=>!e.open);
  if(closed)await look.click();
  const data=await sample(p,reader,{theme:hero.theme,motion:hero.motion,menu:hero.menu},out,id+'-header');
  if(closed)await look.click();
  await p.evaluate(y=>window.scrollTo({top:y,behavior:'instant'}),offset);
  return [...data,...first];
}
async function option(p,id){
  if(!await p.locator('details.look').evaluate(e=>e.open))await p.locator('details.look>summary').click();
  await p.locator(id).click();
  if(id==='#lighting'){
    await p.locator('#light-panel').waitFor({state:'visible'});
    return;
  }
  if(await p.locator('details.look').evaluate(e=>e.open))await p.locator('details.look>summary').click();
  await positionTour(p);
}
const entryOnly=process.argv.includes('--entry-only');
const quick=process.argv.includes('--diagnostic');
const summary=()=>{if(out)fs.writeFileSync(path.join(out,'contrast.json'),JSON.stringify(records,null,1))};
async function check(browser,width,reader){
  const prefix=browser.browserType().name()+'-'+width;
  const {page:p,go,click,errors:issues}=await session(browser,width,{colorScheme:'dark',reducedMotion:'no-preference'});
  const snap=async(name,tab,theme,required=[],look='prism')=>{
    const state=await p.evaluate(()=>({...document.documentElement.dataset,scroll:scrollY}));
    assert.equal(state.product,tab,name);
    assert.equal(state.lighting,look,name);
    assert.equal(state.theme,theme,name);
    const id=prefix+'-'+tab+'-'+theme+'-'+name;
    const keep=out&&(quick||width===390||width===1440);
    if(required.includes('headline'))await positionTour(p);
    const data=await sample(p,reader,hero,keep?out:null,id);
    if(required.includes('theme'))data.push(...await headerSamples(p,reader,id));
    const row={id,state,data,frameType:name.startsWith('entry')?'keyframe replay':'interaction'};
    records.push(row);
    const failed=data.filter(d=>!d.ok).map(d=>d.label+' '+(d.review||d.ratio+' < '+d.threshold));
    for(const key of required) if(!data.some(d=>d.label===key))failed.push('missing '+key);
    if(failed.length)errors.push(id+' '+failed.join(', '));
  };
  const top=['headline','promise','direct','sample','galleryTitle','products','lead','helper','explore','status','join','theme','motion'];
  // Seek to the real first frame even if the runner missed it during navigation.
  // Transforms may move text. Opacity must not make it unreadable.
  const seek=position=>p.evaluate(pos=>{
    for(const a of document.querySelector('.hero').getAnimations({subtree:true})){
      if(!a.animationName||a.effect.getTiming().iterations!==1) continue;
      if(pos==='end')a.finish();
      else {a.pause();a.currentTime=0}
    }
  },position);
  const rest=async()=>{await seek('end');await p.waitForTimeout(210)};
  const scroll=async (tab,theme,name)=>{
    const startY=await p.evaluate(shop=>{
      const item=document.querySelector(shop?'.hero .shot:not([hidden]) .sample-note':'.hero .benefit');
      const r=item.getBoundingClientRect();
      // In the desktop two-column layout, 108px scrolls the demo toolbar
      // offscreen. Keep it in frame while exposing the bottom of the copy.
      const toolbar=document.querySelector('.hero [data-group]:not([hidden]) [data-view]').getBoundingClientRect();
      const delta=Math.min(Math.max(108,r.bottom-innerHeight+60),Math.floor(toolbar.top)-16);
      const start=scrollY;
      window.scrollBy({top:delta,behavior:'instant'});
      return start;
    },tab==='shop');
    await p.waitForTimeout(110);
    assert.ok(startY>=0 && await p.evaluate(()=>scrollY)>startY,'Demo must scroll forward');
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.hero [data-group]:not([hidden]) [data-view],#enlarge')].every(el=>{
      const b=el.getBoundingClientRect();
      return b.width>0 && b.height>0 && b.top>=0 && b.bottom<=innerHeight &&
        el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    })),'Demo controls must be visible and unobstructed after scrolling');
    await snap(name,tab,theme,['helper','screens','enlarge',...(tab==='shop'?['caption','detail']:[])]);
    await positionTour(p);
  };
  try{
    for(const tab of ['life','shop']){
      const route=tab==='life'?'':'?product=business';
      await go(route);await enterTour(p);
      await seek('start');
      await snap('entry',tab,'light',top);
      if(tab==='shop')await scroll(tab,'light','entry-scroll');
      await rest();
      await snap('settled',tab,'light',top);
      await scroll(tab,'light','scrolled');
      if(quick)continue;
      await option(p,'#motion');
      await p.waitForTimeout(220);
      await snap('paused',tab,'light',top);
      assert.equal(await p.locator('html').getAttribute('data-paused'),'true');
      await click('.palette');await p.waitForTimeout(260);
      await snap('paused',tab,'midnight',top);
      await go(route,true);await enterTour(p);
      await snap('refresh',tab,'midnight',top);
      await option(p,'#motion');await rest();
      await scroll(tab,'midnight','scrolled');
      const other=tab==='life'?'shop':'life';
      await click('[data-product-choice='+other+']');await rest();
      await snap('switched',other,'midnight',top);
      await click('.palette');await p.waitForTimeout(260);
      await snap('toggle',other,'light',top);
      await go('',true);await enterTour(p);await rest();
      await snap('refresh',other,'light',top);
      await click('[data-product-choice='+tab+']');await rest();
      await snap('switched',tab,'light',top);
    }
    if(!quick && width===390){
      for(const look of ['aurora','dusk','original']){
        await option(p,'#lighting');await click('[data-preset='+look+']');
        await p.locator('#light-panel').waitFor({state:'hidden'});
        await p.waitForFunction(()=>document.activeElement===document.querySelector('details.look>summary'));
        await rest();
        await snap(look,'shop','light',top,look);
      }
    }
    assert.deepEqual(issues,[],prefix+' page errors');
    console.log('Checked',prefix);
  }finally{await p.close();summary()}
}
// Freeze the next real animation frame after load or activation. No seeking,
// font-ready wait or transition delay before the freeze. The browser can be
// several milliseconds into an animation, so keep timing evidence separately.
async function checkEntry(browser,reader){
  const prefix=browser.browserType().name()+'-390-';
  for(const mode of ['normal','reduce','no-js']){
    const fallback=mode==='no-js';
    const {page:p,go,click,errors:issues}=await session(browser,390,{
      colorScheme:'dark',reducedMotion:mode==='reduce'?'reduce':'no-preference',
      javaScriptEnabled:!fallback
    });
    try{
      if(!fallback)await p.addInitScript(()=>{
        if(location.search==='?product=business')localStorage.setItem('brightwell.theme','light');
        const freeze=source=>{
          window.__frame=null;
          requestAnimationFrame(()=>{
            const active=document.querySelector('.hero').getAnimations({subtree:true}).filter(a=>a.playState==='running');
            window.__frame={source,ms:performance.now(),fonts:document.fonts.status,
              times:active.map(a=>[a.animationName||a.transitionProperty,a.currentTime])};
            for(const a of active)a.pause();
            window.__resumeFrame=()=>{for(const a of active)a.play()};
          });
        };
        document.addEventListener('toggle',e=>{if(e.target.id==='tour' && e.target.open)freeze('load')},true);
        document.addEventListener('click',e=>{
          if(e.target.closest('[data-product-choice]'))freeze('switch');
        },true);
      });
      const capture=async(tab,source)=>{
        if(!fallback)await p.waitForFunction(key=>window.__frame?.source===key,source);
        const state=await p.evaluate(()=>({...document.documentElement.dataset,frame:window.__frame,
          osDark:matchMedia('(prefers-color-scheme:dark)').matches,reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,
          saved:document.documentElement.classList.contains('js')?localStorage.getItem('brightwell.theme'):null}));
        assert.ok(state.osDark);
        assert.equal(state.reduced,mode==='reduce');
        assert.equal(state.theme,'light');
        if(!fallback)assert.equal(state.product,tab);
        const id=prefix+tab+'-light-'+mode+'-'+source;
        const selectors=fallback?Object.fromEntries(Object.entries(hero).map(([label,sel])=>
          [label,['lead','helper','join','explore'].includes(label)?sel.replace('.hero ','.hero [data-copy='+tab+'] '):sel])):hero;
        if(!fallback)await positionTour(p);
        const data=await sample(p,reader,selectors,out,id);
        data.push(...await headerSamples(p,reader,id));
        records.push({id,state,data});
        const required=['lead','helper','join','explore'];
        if(!fallback||tab==='life')required.push('headline','promise','galleryTitle');
        if(!fallback)required.push('products','theme');
        for(const key of required)if(!data.some(d=>d.label===key))errors.push(id+' missing '+key);
        for(const d of data.filter(t=>!t.ok))errors.push(id+' '+d.label+' '+(d.review||d.ratio+' < '+d.threshold));
        if(!fallback)await p.evaluate(()=>window.__resumeFrame());
        return state;
      };
      if(fallback){
        await go('');await enterTour(p);
        assert.equal(await p.locator('[data-product-choice]:visible').count(),0);
        for(const [tab,form] of [['life','lifenook'],['shop','business']]){
          const link=p.locator('[data-copy='+tab+'] .card-join');
          assert.equal(await link.getAttribute('href'),'/signup/?form='+form);
          if(tab==='shop')await link.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
          await capture(tab,'fallback');
        }
      }else{
        for(const tab of ['life','shop']){
          await go(tab==='life'?'':'?product=business',false,true);await enterTour(p);
          const state=await capture(tab,'load');
          if(tab==='shop')assert.equal(state.saved,'light');
          const other=tab==='life'?'shop':'life';
          await click('[data-product-choice='+other+']');
          await capture(other,'switch');
        }
      }
      assert.deepEqual(issues,[]);
      console.log('Checked',prefix+mode,'initial visibility');
    }finally{await p.close();summary()}
  }
}
(async()=>{
  for(const engine of engines){
    if(quick&&engine.name()!=='webkit')continue;
    const browser=await launch(engine);
    try{
      const reader=await browser.newPage();
      if(!quick)await checkEntry(browser,reader);
      if(!entryOnly)for(const width of quick?[390]:[390,430,1440])await check(browser,width,reader);
    }finally{await browser.close()}
  }
  assert.equal(records.length,quick?7:entryOnly?20:164,'Incomplete rendered homepage coverage');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS',records.length,'rendered homepage states');
})().catch(e=>{console.error(e);process.exitCode=1});
