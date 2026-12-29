// Isolated accessibility regression; real narrow viewport + CSS magnification stress, not native OS text scaling.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright-core');
const root=path.resolve(__dirname,'..'),origin='https://brightwell.studio/';
const pages=['','development/','blog/','blog/building-practical-software-for-small-businesses-and-everyday-life/','blog/features-implementation-and-the-learning-curve/','privacy/','terms/','development/lifenook/','development/business/'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
async function run(engine){
 const opts=engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,chromiumSandbox:true}:{};
 const browser=await engine.launch(opts);
 try{
  for(const {width,zoom} of [{width:260,zoom:1},{width:390,zoom:2}]){
   const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    for(const route of pages){
     const page=await context.newPage(),errors=[],outside=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/*',async r=>{
      const request=r.request(),u=new URL(request.url());
      if(u.origin!==new URL(origin).origin||request.method()!=='GET'){outside.push(u.origin);return r.abort();}
      const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
      return r.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
     });
     assert.ok((await page.goto(origin+route)).ok());await page.evaluate(()=>document.fonts.ready.then(()=>true));
     await page.evaluate(zoom=>document.body.style.zoom=String(zoom),zoom);
     const geometry=await page.evaluate(()=>{
      const els=[...document.querySelectorAll('header a,header button')].filter(e=>e.getBoundingClientRect().width>0);
      const rects=els.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,label:e.getAttribute('aria-label')||e.textContent.trim()}});
      const collisions=rects.flatMap((a,i)=>rects.slice(i+1).filter(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1).map(b=>[a.label,b.label]));
      return {viewport:innerWidth,scroll:document.documentElement.scrollWidth,rects,collisions};
     });
     const desc=engine.name()+' '+width+' '+zoom+' '+route;
     assert.equal(geometry.rects.length,12,desc+' brand, four social links, six navigation links and theme control');
     assert.ok(geometry.rects.every(r=>r.left>=-1&&r.right<=width+1&&r.height>=44),desc+' accessible header controls in bounds '+JSON.stringify(geometry.rects));
     assert.deepEqual(geometry.collisions,[],desc+' no overlapping header actions');
     if(zoom===1)assert.ok(geometry.scroll<=width,desc+' ordinary narrow page reflow');
     const control=page.getByRole('switch',{name:'Dark mode',exact:true});
     await control.click();assert.equal(await control.getAttribute('aria-checked'),'true');assert.equal(await page.locator('html').getAttribute('data-theme'),'midnight');
     await control.press('Space');assert.equal(await control.getAttribute('aria-checked'),'false');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
     assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
     await page.close();
    }
   }finally{await context.close()}
   console.log('PASS',engine.name(),width,zoom,'all nine routes: header geometry, targets, pointer and keyboard theme actions; isolated');
  }
 }finally{await browser.close()}
}
(async()=>{for(const engine of (process.env.BROWSER==='chromium'?[chromium]:process.env.BROWSER==='webkit'?[webkit]:[chromium,webkit]))await run(engine)})().catch(error=>{console.error(error);process.exitCode=1});