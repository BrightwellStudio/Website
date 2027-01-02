// Run from the repo with the same Playwright and browsers used by website-browser-qa.
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const env={...process.env};
delete env.BROWSER; // A release must never inherit a single-engine filter.
const early=['--test _tests/pages-deployment.test.cjs','_tests/seo.cjs','_tests/social-cards.cjs',
  '_tests/visual-layout.cjs --static-only'];
const consent=['--test _tests/campaign.cjs','_tests/signup-forms.cjs','_tests/tiktok.cjs',
  '_tests/meta-isolated.cjs','_tests/waitlist-leads.cjs'];
const layout='_tests/visual-layout.cjs', narrow='_tests/narrow-header.cjs';
const zoom='_tests/story-zoom.cjs', fixtures='_tests/waitlist-fixtures.cjs';
const contrast='_tests/hero-contrast.cjs', site='_tests/site-audit.cjs';
const additional=[narrow,zoom,fixtures,contrast,site];
const live=['_tests/visual-layout.cjs --live','_tests/hero-contrast.cjs --live','_tests/site-audit.cjs --live'];
const mode=process.argv[2]||'--local';
if(process.argv.length>3||!['--browser-ci','--parallel','--local','--additional','--live'].includes(mode))throw Error('Use --browser-ci, --parallel, --local, --additional or --live');
const browserSuites=[...consent,layout,...additional];
const suites=mode==='--browser-ci'?browserSuites:
  mode==='--live'?live:mode==='--additional'?additional:[...early,...browserSuites];
env.QA_SCREENSHOT_DIR=path.resolve(env.QA_SCREENSHOT_DIR||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'brightwell-audit-')));
fs.mkdirSync(env.QA_SCREENSHOT_DIR,{recursive:true});
console.log('Evidence:',env.QA_SCREENSHOT_DIR);
const results=[];
function execute(suite,lane) {
  const dir=lane ? path.join(env.QA_SCREENSHOT_DIR,lane) : env.QA_SCREENSHOT_DIR;
  fs.mkdirSync(dir,{recursive:true});
  console.log('Running',suite);
  return new Promise(resolve=>{
    const child=spawn(process.execPath,suite.split(' '),{
      cwd:path.resolve(__dirname,'..'),stdio:'inherit',env:{...env,QA_SCREENSHOT_DIR:dir}
    });
    let error;
    child.once('error',e=>{error=e.message});
    child.once('close',(status,signal)=>{
      results.push({suite,status,signal,error});
      fs.writeFileSync(path.join(env.QA_SCREENSHOT_DIR,'release-audit.json'),JSON.stringify({mode,expected:suites.length,results},null,2));
      resolve(!error && status===0);
    });
  });
}
async function run(){
  if(mode==='--parallel'||mode==='--browser-ci'){
    // Separate browser processes and evidence directories. Keep both engines in every suite.
    const lanes={
      layout: [layout,narrow],
      interactions: [...consent,zoom,fixtures,site],
      contrast: [contrast]
    };
    const preflight=mode==='--browser-ci'?[]:early;
    require('node:assert/strict').deepEqual([...preflight,...Object.values(lanes).flat()].sort(),[...suites].sort());
    for(const suite of preflight) if(!await execute(suite)) return;
    await Promise.all(Object.entries(lanes).map(async ([name,group])=>{
      for(const suite of group) await execute(suite,name);
    }));
  }else{
    for(const suite of suites) if(!await execute(suite) && mode==='--live')break;
  }
}
run().then(()=>{
  const failures=results.filter(r=>r.status!==0||r.error||r.signal);
  if(failures.length||results.length!==suites.length){
    console.error('HOLD. Incomplete or failed audit.',failures);
    process.exitCode=1;
  }else console.log('PASS',suites.length,'suites',mode);
}).catch(error=>{console.error(error);process.exitCode=1});
