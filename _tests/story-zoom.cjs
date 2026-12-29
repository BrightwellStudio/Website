// Local product story reflow fixture. CSS magnification is not native OS text scaling.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright-core');
const root=path.resolve(__dirname,'..'),evidence=process.argv[2],origin='https://brightwell.studio/';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
async function run(engine) {
  const browser=await engine.launch(engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,chromiumSandbox:true}:{});
  const rows=[];
  try {
    for(const {width,zoom} of [{width:320,zoom:1},{width:390,zoom:1},{width:390,zoom:2},{width:1440,zoom:1}]) for(const theme of ['light','midnight']) {
      const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
      const errors=[],outside=[];
      page.on('pageerror',err=>errors.push(err.message));
      try {
        await page.route('**/*',async route=>{
          const request=route.request(),url=new URL(request.url());
          if(url.origin!==new URL(origin).origin||request.method()!=='GET'){outside.push(url.origin);return route.abort();}
          const file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
          if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
          return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
        });
        assert.ok((await page.goto(origin)).ok());
        await page.evaluate(()=>document.fonts.ready.then(()=>true));
        if(theme==='midnight')await page.getByRole('switch',{name:'Dark mode',exact:true}).click();
        await page.evaluate(z=>document.body.style.zoom=String(z),zoom);
        const initial=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,cta:[...document.querySelectorAll('.card-join')].map(x=>Math.round(x.getBoundingClientRect().bottom))}));
        const sections=page.locator('.demo-disclosure summary');
        await sections.nth(0).click();
        await page.locator('label:has(#day1)').click();
        assert.ok(await page.locator('#day1').isChecked());
        assert.ok(await page.locator('#lifenook .s1').isVisible());
        await sections.nth(1).click();
        await page.locator('label:has(#wax2)').click();
        assert.ok(await page.locator('#wax2').isChecked());
        assert.deepEqual(await page.locator('#business .state:visible .money b').allInnerTexts(),['$7.00','$7.00']);
        const expanded=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,offenders:[...document.querySelectorAll('main *')].filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(x=>x.id||x.className||x.tagName)}));
        assert.equal(initial.scroll,width,'Initial page reflow');
        assert.equal(expanded.scroll,width,'Expanded page reflow');
        assert.deepEqual(expanded.offenders,[]);
        assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
        if(zoom===1&&width===390)assert.deepEqual(initial.cta,[484,787]);
        rows.push({engine:engine.name(),width,zoom,theme,initial,expanded});
        if(evidence&&width===390&&zoom===2&&theme==='light')await page.screenshot({path:path.join(evidence,'story-expanded-'+engine.name()+'.png')});
        console.log('PASS',engine.name(),width,zoom,theme,'actual responsive layout, routines and cost calculation');
      } finally {await page.close();}
    }
  } finally {await browser.close();}
  return rows;
}
(async()=>{const rows=[];for(const engine of [chromium,webkit])rows.push(...await run(engine));if(evidence)fs.writeFileSync(path.join(evidence,'story-reflow-results.json'),JSON.stringify(rows,null,2));console.log('PASS',rows.length,'matched candidate checks')})().catch(err=>{console.error(err);process.exitCode=1});