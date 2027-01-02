// Complement visual-layout and the consent suites. No live forms or writes.
const {fs,path,assert,base,root,live,out,engines,launch,session}=require('./audit-browser.cjs');
const {sample}=require('./paint-contrast.cjs');
const {execFileSync}=require('node:child_process');
const pages=['','development/','development/lifenook/','development/business/','blog/',
 'blog/building-practical-software-for-small-businesses-and-everyday-life/',
 'blog/features-implementation-and-the-learning-curve/','blog/market-day-costs/','blog/candle-pricing/','blog/when-stock-sells-out/','blog/goals-for-2027/','blog/wrapping-up-2026/','privacy/','terms/','signup/','confirmed/'];
const inventory=execFileSync('git',['ls-files','*.html'],{encoding:'utf8',cwd:root}).trim().split(/\r?\n/);
assert.deepEqual(pages.map(r=>r+'index.html').sort(),inventory.sort(),'Every HTML page needs audit coverage');
const findings=new Set(), links=[], summary=[], measurements=[];
const quick=process.argv.includes('--diagnostic');
const check=(ok,note)=>{if(!ok)findings.add(note)};
const snapshots={
 title:'main h1,main h1 span', heading:'main h2,main h2 span',
 copy:'main p:not(.sr-only),main li:not(:has(a))',action:'main a:not(.open-image,.brand,.skip),main summary',
 header:'header nav a:not(.brand)',buttons:'main button:not(.icon-button,[disabled])'
};
function geometry(){
  const shown=e=>e.getClientRects().length && e.offsetWidth>0 && e.offsetHeight>0 && getComputedStyle(e).visibility==='visible';
  const bad=new Set();
  const report=(e,reason)=>bad.add(reason+' '+(e.id||e.getAttribute('aria-label')||e.className||e.innerText?.trim()||e.tagName).slice(0,39));
  if(document.documentElement.scrollWidth>innerWidth+1)bad.add('page width '+document.documentElement.scrollWidth+' > '+innerWidth);
  // aria-hidden art can still be wrong in the rendered card. Inspect it before the accessibility filter.
  for(const list of document.querySelectorAll('#updates,#posts,.index-posts,.update-section')){
    const dates=[...list.querySelectorAll('time[datetime]')];
    let previous='9999-12-31';
    for(const time of dates){
      const date=time.dateTime;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))report(time,'invalid date');
      if(date>previous)report(time,'newer entry below older entry');
      previous=date;
    }
    for(const item of list.querySelectorAll('article.post-feature,figure.update-shot,:scope > a[href*="development/"]')){
      if(!item.querySelector('time[datetime]'))report(item,'missing date');
    }
  }
  for(const card of document.querySelectorAll('.post-feature:has(.cover-art)')){
    const art=card.querySelector('.cover-art,.story-art,.peek');
    const frame=art.matches('.cover-art')?art:card;
    const bounds=frame.getBoundingClientRect();
    if(!shown(art)&&innerWidth>=360)report(card,'missing card art');
    for(const el of card.querySelectorAll('.cover-art img,.cover-art svg,.peek,.story-art')){
      if(!shown(el))continue;
      const r=el.getBoundingClientRect();
      if(r.left<bounds.left-1||r.top<bounds.top-1||r.right>bounds.right+1||r.bottom>bounds.bottom+1)
        report(card,'cropped card artwork');
      if(el.matches('img')&&!el.closest('.river-art')&&getComputedStyle(el).objectFit==='cover')
        report(card,'unreviewed image crop');
      for(const label of el.querySelectorAll('text')){
        const b=label.getBoundingClientRect();
        if(b.left<r.left||b.top<r.top||b.bottom>r.bottom||b.right>r.right)report(card,'clipped illustration label');
      }
    }
  }
  for(const link of document.querySelectorAll('a[target="_blank"],a[href^="https://"]')){
    if(!link.relList.contains('noopener')||!link.relList.contains('noreferrer'))report(link,'external link protection');
  }
  if(location.pathname==='/blog/'){
    const posts=[...document.querySelectorAll('.field-notes a')];
    if(posts.length!==7||posts.some(a=>!a.querySelector('time[datetime]')||a.querySelector('img')||!a.pathname.startsWith('/blog/')))bad.add('Review field notes pairing and dates');
    if(!getComputedStyle(document.querySelector('.field-mast'),'::before').backgroundImage.includes('desoto-fields.webp'))bad.add('Field notes artwork');
  }
  if(location.pathname==='/'){
    if(!getComputedStyle(document.querySelector('#about')).backgroundImage.includes('desoto-fields.webp'))bad.add('DeSoto banner');
    for(const card of document.querySelectorAll('.choices article')){
      const demo=card.querySelector('.sampler');
      if(!shown(demo)||demo.scrollWidth>demo.clientWidth+1)report(card,'sample not in frame');
    }
  }
  const elements=[...document.querySelectorAll('a,button,summary,.open-image img,h1,h2,h3,p,th,td,label,figcaption')].filter(shown);
  const controls=[];
  for(const el of elements) {
    if(el.closest('details:not([open])')&&!el.closest('summary'))continue;
    if(el.closest('dialog:not([open]),.sr-only,.sr,.skip,[aria-hidden=true]')||getComputedStyle(el).clipPath==='inset(50%)')continue;
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    const interactive=el.matches('a,button,summary');
    if(style.display==='inline'&&!interactive)continue;
    let left=0,right=innerWidth;
    for(let a=el.parentElement;a;a=a.parentElement){
      const s=getComputedStyle(a);
      if(s.overflowX==='auto'||s.overflowX==='scroll'){left=-Infinity;right=Infinity;break}
      if(s.overflowX==='hidden'||s.overflowX==='clip'){
        const b=a.getBoundingClientRect();left=Math.max(left,b.left);right=Math.min(right,b.right);
      }
    }
    if(r.left<left-2||r.right>right+2)report(el,'outside');
    // Decorative phone bezels extend beyond the link. Check the image itself.
    if(el.matches('.open-image img') && !el.naturalWidth)report(el,'missing image');
    if(!el.matches('.open-image')&&el.clientWidth&&el.scrollWidth>el.clientWidth+3&&style.overflowX!=='auto')report(el,'content width');
    if(el.scrollHeight>el.clientHeight+3&&el.clientHeight&&['hidden','clip'].includes(style.overflowY))report(el,'cut off');
    if(!interactive||el.closest('p,li,td,figcaption')||style.display==='inline')continue;
    if(r.width<23.9||r.height<23.9)report(el,'small target');
    if(el.matches('.palette,.hero .primary,.switch button,#motion,#menu-button')&&r.height<43.9)report(el,'short main control');
    for(const [other,b] of controls){
      if(el.contains(other)||other.contains(el))continue;
      if(Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>2&&Math.min(r.right,b.right)-Math.max(r.left,b.left)>2)
        report(el,'overlap with '+(other.id||other.innerText.slice(0,25)));
    }
    controls.push([el,r]);
  }
  return [...bad];
}
async function inventoryLinks(p,route){
  const data=await p.evaluate(()=>({
    ids:[...document.querySelectorAll('[id]')].map(e=>e.id),
    hrefs:[...document.querySelectorAll('a[href]')].map(e=>e.href),
    files:[...document.querySelectorAll('img[src],link[rel~=icon],link[rel=stylesheet],link[rel=preload],script[src]')].map(e=>e.href||e.src)
  }));
  assert.equal(new Set(data.ids).size,data.ids.length,'Duplicate id on /'+route);
  links.push({route,...data});
}
function checkLinks(){
  assert.equal(links.length,pages.length);
  for(const {route,hrefs,files} of links)for(const href of [...hrefs,...files]){
    const url=new URL(href);
    if(url.protocol==='mailto:'){assert.equal(url.pathname,'hello@brightwell.studio');continue}
    assert.equal(url.protocol,'https:',route+' '+href);
    if(url.origin!==new URL(base).origin){assert.ok(!files.includes(href),'External resource '+href);continue}
    const rel=decodeURIComponent(url.pathname.slice(1));
    if(rel.endsWith('/')||!rel||rel.endsWith('index.html')){
      const item=links.find(doc=>doc.route===rel.replace(/index\.html$/,''));
      assert.ok(item,route+' missing '+href);
      if(url.hash)assert.ok(item.ids.includes(decodeURIComponent(url.hash.slice(1))),route+' missing anchor '+href);
    }else{
      const file=path.resolve(root,rel);
      assert.ok(file.startsWith(root+path.sep)&&fs.statSync(file).size>0,'Missing asset '+href);
    }
  }
  console.log('Inventory',links.length,'pages,',links.reduce((n,l)=>n+l.hrefs.length,0),'link references,',new Set(links.flatMap(l=>l.files)).size,'resources');
}
// Enlarge computed text, including fixed px sizes. This differs from the
// separate CSS-zoom tests and does not simulate a specific OS text scale.
async function fontScale(p,zoom) {
  await p.evaluate(async factor=>{
    const sizes=Array.from(document.body.querySelectorAll('*')).filter(e=>e instanceof HTMLElement&&
      !e.matches('script,style')&&[...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))
      .map(e=>[e,parseFloat(getComputedStyle(e).fontSize)]);
    for(const [e,size] of sizes)e.style.setProperty('font-size',size*factor+'px','important');
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  },zoom);
}
async function homepageJourney(p,click){
  // Activate every thumbnail through the visible controls, including keyboard
  // focus transfer into the viewer and restoration on Escape.
  const views={life:['home','planner','tools'],shop:['inventory','insights']};
  for(const [product,names] of Object.entries(views)){
    await click('[data-product-choice='+product+']');
    for(const view of names){
      const control=p.locator('[data-view='+view+']');
      await control.press('Enter');
      assert.equal(await control.getAttribute('aria-pressed'),'true');
      assert.equal(await p.locator('[data-shot]:visible').getAttribute('data-shot'),view);
      const img=await p.locator('[data-shot]:visible img').evaluate(i=>i.src);
      await p.locator('#enlarge').press('Enter');
      await p.locator('#viewer[open]').waitFor();
      assert.ok(await p.locator('#viewer').evaluate(d=>d.contains(document.activeElement)));
      assert.equal(await p.locator('#viewer img').evaluate(async i=>{await i.decode();return i.src}),img);
      const zoom=p.locator('#zoom');
      const before=await zoom.innerText();
      await zoom.press('Enter');
      assert.notEqual(await zoom.innerText(),before);
      await p.keyboard.press('Escape');
      await p.locator('#viewer').waitFor({state:'hidden'});
      assert.ok(await p.locator('#enlarge').evaluate(b=>b.matches(':focus')));
    }
  }
  await click('[data-product-choice=life]');
  await click('[data-view=home]');
  // Stub clipboard access before exercising either outcome. Never touch the OS clipboard.
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async value=>{window.__copied=value}
  }}));
  await click('#copy-email');
  assert.equal(await p.evaluate(()=>window.__copied),'hello@brightwell.studio');
  assert.equal(await p.locator('#copy-status').innerText(),'Address copied');
  await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('fixture denied')}});
  await click('#copy-email');
  assert.match(await p.locator('#copy-status').innerText(),/Address selected/);
  assert.equal(await p.evaluate(()=>window.getSelection().toString().trim()),'hello@brightwell.studio');
}
async function routes(browser,width,reader){
  const name=browser.browserType().name()+'-'+width;
  const {page:p,go,click,errors}=await session(browser,width,{reducedMotion:'reduce'});
  try{
    for(const route of pages){
      const routeId=route.replaceAll('/','-')||'home-';
      const id=name+'-'+routeId;
      await go(route);
      if(name==='chromium-390')await inventoryLinks(p,route);
      if (!route) {
        assert.equal(await p.locator('#products #lifenook-interest:visible,#products #business-interest:visible').count(),2);
        assert.equal(await p.locator('#tour').evaluate(el=>el.open),false);
        for (const issue of await p.evaluate(geometry))check(false,id+' closed '+issue);
        const groceries='#day label:nth-of-type(2)';
        await click(groceries);
        assert.equal(await p.locator('#done').innerText(),'2 of 3 done');
        await click(groceries);
        await click('#more'); await click('#more');
        assert.equal(await p.locator('#number').innerText(),'12');
        assert.match(await p.locator('#numbers').innerText(),/12 candles.*\$60/);
        assert.match(await p.locator('#delta').innerText(),/Order covered/);
        await click('#less'); await click('#less');
        await click('.seg button[aria-controls=posts]');
        assert(await p.locator('#posts').isVisible());
        await click('.seg button[aria-controls=updates]');
        assert(await p.locator('#updates').isVisible());
        await click('#tour > summary');
        await p.locator('[data-record=estimate] img').waitFor({state:'attached'});
      }
      await p.evaluate(async()=>{
        // The closed image viewer has no source until a preview is chosen.
        const all=Array.from(document.images).filter(i=>!i.closest('#viewer') || i.hasAttribute('src'));
        for(const i of all)i.loading='eager';
        await Promise.all(all.map(i=>i.decode()));
        if(all.some(i=>!i.naturalWidth))throw Error('Undecoded image');
      });
      if(out&&(!route||route==='blog/'||route==='development/')){
        const selector=route?'.index-posts':'.choices';
        p.__capture=true;
        try{
          await p.locator(selector).screenshot({path:path.join(out,id+'cards.png'),animations:'disabled'});
          if(!route)await p.locator('#updates').screenshot({path:path.join(out,id+'updates.png'),animations:'disabled'});
        }finally{p.__capture=false}
        await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      }
      assert.equal(await p.locator('main h1:visible').count(),1,id+' one active heading');
      assert.equal(await p.locator('.palette').count(),1);
      await p.locator('.palette').focus();
      await p.keyboard.press('Space');
      await p.waitForFunction(()=>document.documentElement.dataset.theme==='midnight');
      for(const zoom of [1,1.25]){
        if(zoom>1)await fontScale(p,zoom);
        for(const theme of ['midnight','light']){
          if(await p.locator('html').getAttribute('data-theme')!==theme)await click('.palette');
          await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
          await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
          const key=id+theme+'-'+zoom;
          const checks=await p.evaluate(geometry);
          for(const issue of checks)check(false,key+' '+issue);
          if(route===''&&zoom>1){
            await click('[data-product-choice=shop]');
            for(const issue of await p.evaluate(geometry))check(false,key+' shop '+issue);
            await click('[data-product-choice=life]');
          }
          if(zoom===1){
            const data=await sample(p,reader,snapshots,out,key);
            measurements.push({id:key,data});
            check(data.some(d=>d.label==='title'),key+' no heading measured');
            for(const d of data.filter(d=>!d.ok))check(false,key+' '+d.text+' '+d.ratio+' < '+d.threshold);
          }
          if(!route&&zoom===1)await homepageJourney(p,click);
          summary.push(key);
        }
      }
      console.log('Checked',id);
    }
    assert.deepEqual(errors,[],name+' browser errors');
  }finally{await p.close()}
}
(async()=>{
 try{
  for(const engine of engines){
    if(quick&&engine.name()!=='chromium')continue;
    const b=await launch(engine);
    try{
      const reader=await b.newPage();
      for(const width of [390,1440])await routes(b,width,reader);
    }finally{await b.close()}
  }
  checkLinks();
  assert.equal(summary.length,pages.length*2*2*2*(quick?1:2),'Incomplete page matrix');
  assert.equal(measurements.length,summary.length/2);
  assert.equal(findings.size,0,[...findings].join('\n'));
  console.log('PASS',summary.length,'route, size, theme and text-scale states +',measurements.length,'paint samples');
 }finally{
  if(out)fs.writeFileSync(path.join(out,'site-audit.json'),JSON.stringify({summary,measurements,findings:[...findings]},null,1));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
