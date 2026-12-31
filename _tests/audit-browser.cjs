const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright-core');
const root=path.resolve(__dirname,'..');
const base='https://brightwell.studio/';
const live=process.argv.includes('--live');
const out=process.env.QA_SCREENSHOT_DIR;
if(out) fs.mkdirSync(out,{recursive:true});
const engines=[chromium,webkit];
const launch=engine=>engine.launch(engine===chromium?{executablePath:process.env.CHROME_PATH,chromiumSandbox:true}:{});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg'};
async function session(browser,width,options={},mock) {
  const mobile=width<=600;
  const page=await browser.newPage({viewport:{width,height:mobile?844:980},isMobile:mobile,hasTouch:mobile,
    deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false,...options});
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
  page.on('requestfailed',r=>{if(!/cancelled|ABORTED|cancelled load/i.test(r.failure()?.errorText||'')) errors.push('Failed '+new URL(r.url()).pathname)});
  page.on('console',m=>{
    if(m.type()!=='error')return;
    // WebKit refuses Playwright's temporary screenshot stylesheet on strict pages.
    if(page.__capture && /^Refused to apply a stylesheet because its hash/.test(m.text()))return;
    errors.push(m.text().slice(0,165));
  });
  await page.route('**/*',async r=>{
    const q=r.request(),url=new URL(q.url());
    if(q.method()==='GET'){
      if(q.url().startsWith(base)){
        if(live)return r.continue();
        const f=path.resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
        if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())
          return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});
      }else if(!live&&mock&&await mock(r,url))return;
    }
    errors.push('Unexpected '+q.method()+' '+url.origin+url.pathname);
    return r.abort();
  });
  const go=async (route,reload=false,early=false)=>{
    const response=await (reload?page.reload():page.goto(base+route,{waitUntil:early?'domcontentloaded':'load'}));
    assert.equal(response?.status(),200,route+' did not load');
    if(live)assert.equal(response.headers()['x-brightwell-release'],require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'Unverified live revision');
    if(!early)await page.evaluate(()=>document.fonts.ready.then(()=>true));
  };
  const click=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
  return {page,go,click,errors};
}
module.exports={fs,path,assert,base,root,live,out,engines,launch,session};
