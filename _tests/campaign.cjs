// Offline. Never send a submission or an analytics hit.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const vm = require('node:vm');
const {signup,head} = require('../_scripts/campaign-source.cjs');
const page = readFileSync('signup/index.html','utf8').replaceAll('\r\n','\n');
const query = 'utm_source=fb&utm_medium=paid_social&utm_content=52572200599920&utm_campaign=lifenook_beta&utm_term=work&placement=Messenger';
const junk = '&email=private%40example.com&fbclid=secret&utm_id=invalid';
const origin = 'https://brightwell.studio';
function simulate(search, allow, privacy=false, isSignup=true, enabled=true) {
  const frame = {contentWindow:{}}, listener={}, scripts=[];
  const controls={'#signup-frame':frame,'#analytics':{checked:allow},'#choice':{},'#direct':{},'#alternatives':{},'#signup':{}};
  const links=['https://tally.so/r/9NOGxX','https://tally.so/r/WJP9QR','https://tally.so/r/unknown','https://example.org/',origin+'/development/'].map(href=>({href}));
  const window = {addEventListener:(k,fn)=>{listener[k]=fn}};
  const document = {addEventListener:window.addEventListener,querySelector:id=>controls[id],
    querySelectorAll:()=>links,createElement:()=>({}),head:{append:s=>scripts.push(s)}};
  const code = isSignup ? signup : head.slice(head.lastIndexOf('(() => {'), head.lastIndexOf('configureMetaChoices('));
  const updated = code.replace(/const measurement = '[^']*'/,"const measurement = '"+(enabled?'G-0000000000':'')+"'");
  const location = {origin,search:'?'+search,pathname:isSignup?'/signup/':'/'};
  vm.runInNewContext(updated,{window,document,URL,URLSearchParams,location,history:{replaceState(){}},navigator:{globalPrivacyControl:privacy}});
  listener.DOMContentLoaded();
  function send(event='Tally.FormSubmitted',formId='BEZ461',from='https://tally.so',source=frame.contentWindow) {
    listener.message({origin:from,source,data:JSON.stringify({event,payload:{formId,id:'respondent-secret',fields:[{value:'private@example.com'}]}})});
  }
  return {frame,links,send,scripts,window,controls};
}
test('only the exact compiled script runs on the dedicated page',()=>{
  assert.ok(page.includes("<script id=\"campaign\">"+signup+"</script>"));
  assert.ok(page.includes("script-src 'sha256-"+createHash('sha256').update(signup).digest('base64')+"'"));
});
test('organic and ambiguous clicks stay unchanged',()=>{
  for (const q of ['','fbclid=secret','utm_source=fb&utm_medium=social',query+'&utm_source=ig']) {
    assert.equal(simulate(q,false,false,false).links[0].href,'https://tally.so/r/9NOGxX');
  }
});
test('paid links retain only safe labels and approved destinations',()=>{
  const {links}=simulate(query+junk,false,false,false);
  assert.equal(links[0].href,'/signup/?form=lifenook&'+query);
  assert.equal(links[1].href,'/signup/?form=business&'+query);
  assert.equal(links[2].href,'https://tally.so/r/unknown');
  assert.equal(links[3].href,'https://example.org/');
  assert.equal(links[4].href,origin+'/development/?'+query);
  assert.equal(simulate(query+junk,false,false,false,false).links[0].href,'https://tally.so/r/9NOGxX?'+query);
  assert.equal(simulate('form=unknown&'+query,true).frame.src,undefined);
});
test('no Google request without consent, eligible tags and enabled configuration',()=>{
  for(const s of [simulate('form=lifenook-beta&'+query,false),simulate('form=lifenook-beta&'+query,true,true),simulate('form=lifenook-beta',true),simulate('form=lifenook-beta&'+query,true,false,true,false)]) {
    s.send(); assert.equal(s.scripts.length,0); assert.equal(s.window.dataLayer,undefined);
  }
});
test('ignore other windows, forms, non-submit events and views, count an approved submission once',()=>{
  const s=simulate('form=lifenook-beta&'+query+junk,true);
  assert.equal(s.frame.src,'https://tally.so/embed/BEZ461?alignLeft=1&'+query);
  s.send('Tally.FormPageView');s.send(undefined,'9NOGxX');s.send(undefined,undefined,'https://example.org');s.send(undefined,undefined,undefined,{});
  assert.equal(s.scripts.length,0);
  s.send();s.send();
  assert.equal(s.scripts.length,1);
  const data=s.window.dataLayer;
  assert.equal(data.filter(args=>args[0]==='event'&&args[1]==='generate_lead').length,1);
  assert.equal(data[3][2].signup_form,'lifenook-beta');
  assert.equal(data[2][2].send_page_view,false);
  assert.equal(data[2][2].page_location,origin+'/signup/?form=lifenook-beta&'+query);
  assert.doesNotMatch(JSON.stringify(data),/secret|private|fbclid|@|fields|invalid/);
});

test('all four routes carry numeric Meta labels, including Instagram, with separate form counts',()=>{
  for (const [key,id] of Object.entries({lifenook:'9NOGxX',business:'WJP9QR','lifenook-beta':'BEZ461','business-pilot':'kb5agZ'})){
    const paid = 'utm_source=ig&utm_medium=paid_social&utm_campaign=123&utm_id=123&utm_term=456&utm_content=789&placement=Instagram_Stories';
    const s=simulate('form='+key+'&'+paid,true);
    assert.equal(s.frame.src,'https://tally.so/embed/'+id+'?alignLeft=1&'+paid);
    s.send(undefined,id);
    assert.equal(s.window.dataLayer[3][2].signup_form,key);
  }
});
