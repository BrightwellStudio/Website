// Run from the repo with the same Playwright and browsers used by website-browser-qa.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const env={...process.env};
delete env.BROWSER; // A release must never inherit a single-engine filter.
const previous=[
  '--test _tests/pages-deployment.test.cjs','_tests/seo.cjs','_tests/social-cards.cjs',
  '_tests/visual-layout.cjs --static-only','--test _tests/campaign.cjs','_tests/signup-forms.cjs',
  '_tests/tiktok.cjs','_tests/meta-isolated.cjs','_tests/waitlist-leads.cjs','_tests/visual-layout.cjs'
];
const additional=['_tests/narrow-header.cjs','_tests/story-zoom.cjs','_tests/waitlist-fixtures.cjs',
  '_tests/hero-contrast.cjs','_tests/site-audit.cjs'];
const live=['_tests/visual-layout.cjs --live','_tests/hero-contrast.cjs --live','_tests/site-audit.cjs --live'];
const mode=process.argv[2]||'--local';
if(process.argv.length>3||!['--local','--additional','--live'].includes(mode))throw Error('Use --local, --additional or --live');
const suites=mode==='--local'?[...previous,...additional]:mode==='--live'?live:additional;
env.QA_SCREENSHOT_DIR=path.resolve(env.QA_SCREENSHOT_DIR||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'brightwell-audit-')));
fs.mkdirSync(env.QA_SCREENSHOT_DIR,{recursive:true});
console.log('Evidence:',env.QA_SCREENSHOT_DIR);
const results=[];
for(const suite of suites){
  console.log('Running',suite);
  const {status,error,signal}=spawnSync(process.execPath,suite.split(' '),{
    cwd:path.resolve(__dirname,'..'),stdio:'inherit',env
  });
  results.push({suite,status,signal,error:error?.message});
  fs.writeFileSync(path.join(env.QA_SCREENSHOT_DIR,'release-audit.json'),JSON.stringify({mode,expected:suites.length,results},null,2));
  if(status!==0&&mode==='--live')break;
}
const failures=results.filter(r=>r.status!==0);
if(failures.length||results.length!==suites.length){
  console.error('HOLD. Incomplete or failed audit.',failures);
  process.exitCode=1;
}else console.log('PASS',suites.length,'suites',mode);
