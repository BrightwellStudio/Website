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
  const controls={'#signup-frame':frame,'#analytics':{checked:allow},'#choice':{},'#direct':{},'#alternatives':{},'#signup':{},'#signup-title':{},'#youtube-note':{hidden:true}};
  const links=[origin+'/signup/?form=lifenook',origin+'/signup/?form=business','https://tally.so/r/unknown','https://example.org/',origin+'/development/'].map(href=>({href,relList:new Set()}));
  controls['meta[name="color-scheme"]']={};
  controls['meta[name="theme-color"]']={};
  controls['.palette']={setAttribute(){},addEventListener(){}};
  const window = {dispatchEvent(){},addEventListener:(k,fn)=>{
    const previous=listener[k];
    listener[k]=event=>{previous?.(event);fn(event)};
  }};
  const document = {documentElement:{dataset:{}},addEventListener:window.addEventListener,querySelector:id=>controls[id],
    querySelectorAll:selector=>selector.startsWith('#alternatives')?[]:links,createElement:()=>({}),head:{append:s=>scripts.push(s)}};
  const code = isSignup ? signup : head.slice(head.lastIndexOf('(() => {'), head.lastIndexOf('configureMetaChoices('));
  const updated = code.replace(/const measurement = '[^']*'/,"const measurement = '"+(enabled?'G-0000000000':'')+"'");
  const location = {origin,search:'?'+search,pathname:isSignup?'/signup/':'/'};
  const navigator={globalPrivacyControl:privacy};
  vm.runInNewContext(updated,{window,document,Event,URL,URLSearchParams,location,history:{replaceState(){}},navigator});
  listener.DOMContentLoaded();
  function send(event='Tally.FormSubmitted',formId='BEZ461',from='https://tally.so',source=frame.contentWindow) {
    listener.message({origin:from,source,data:JSON.stringify({event,payload:{formId,id:'respondent-secret',fields:[{value:'private@example.com'}]}})});
  }
  return {frame,links,send,scripts,window,controls,navigator};
}
test('only the exact compiled script runs on the dedicated page',()=>{
  assert.ok(page.includes("<script id=\"campaign\">"+signup+"</script>"));
  assert.ok(page.includes("script-src 'sha256-"+createHash('sha256').update(signup).digest('base64')+"'"));
});
test('only exact YouTube referrals reach the matching Tally waitlist, never GA4',()=>{
  for (const [key,id,campaign,other] of [['business','WJP9QR','shop_shorts','channel'],['lifenook','9NOGxX','channel','shop_shorts']]) {
    const tags='utm_source=youtube&utm_medium=organic_social&utm_campaign='+campaign;
    const q='form='+key+'&'+tags;
    for(const privacy of [false,true]) {
      const s=simulate(q,true,privacy);
      assert.equal(s.frame.src,'https://tally.so/embed/'+id+'?alignLeft=1&'+tags);
      assert.equal(s.controls['#direct'].href,'https://tally.so/r/'+id+'?'+tags);
      assert.equal(s.controls['#youtube-note'].hidden,false);
      assert.equal(s.controls['#choice'].hidden,true);
      s.send('Tally.FormSubmitted',id);
      assert.equal(s.scripts.length,0);
      assert.equal(s.window.dataLayer,undefined);
    }
    for(const bad of [q.replace(campaign,other),q+'&utm_source=youtube',q+junk,q+'&via=meta',q+'&via=tiktok',q.replace('organic_social','paid_social')]) {
      const s=simulate(bad,true);
      assert.equal(s.frame.src,'https://tally.so/embed/'+id+'?alignLeft=1');
      assert.equal(s.controls['#direct'].href,'https://tally.so/r/'+id);
      assert.equal(s.controls['#youtube-note'].hidden,true);
    }
    for(const form of ['business-pilot','lifenook-beta']) assert.ok(!simulate('form='+form+'&'+tags,false).frame.src.includes('utm_'));
    assert.equal(simulate(q+'&form='+key,true).frame.src,undefined);
  }
});
test('organic and ambiguous clicks stay unchanged',()=>{
  for (const q of ['','fbclid=secret','utm_source=fb&utm_medium=social',query+'&utm_source=ig']) {
    assert.equal(simulate(q,false,false,false).links[0].href,origin+'/signup/?form=lifenook');
  }
});
test('paid links retain only safe labels and approved destinations',()=>{
  const {links}=simulate(query+junk,false,false,false);
  assert.equal(links[0].href,'/signup/?form=lifenook&'+query);
  assert.equal(links[1].href,'/signup/?form=business&'+query);
  assert.equal(links[2].href,'https://tally.so/r/unknown');
  assert.equal(links[3].href,'https://example.org/');
  assert.equal(links[4].href,origin+'/development/?'+query);
  assert.ok(links[4].relList.has('noreferrer'));
  assert.equal(simulate(query+junk,false,false,false,false).links[0].href,'/signup/?form=lifenook&'+query);
  assert.equal(simulate('form=unknown&'+query,true).frame.src,undefined);
});
test('no Google request without consent, eligible tags and enabled configuration',()=>{
  for(const s of [simulate('form=lifenook-beta&'+query,false),simulate('form=lifenook-beta&'+query,true,true),simulate('form=lifenook-beta',true),simulate('form=lifenook-beta&'+query,true,false,true,false)]) {
    s.send(); assert.equal(s.scripts.length,0); assert.equal(s.window.dataLayer,undefined);
  }
});
test('Google analytics respects a privacy signal enabled after opening the form',()=>{
  for(const [signal,value] of [['globalPrivacyControl',true],['doNotTrack','1']]){
    const s=simulate('form=business&'+query,true);
    assert.equal(s.controls['#choice'].hidden,false);
    s.navigator[signal]=value;
    s.send(undefined,'WJP9QR');
    assert.equal(s.controls['#analytics'].disabled,true);
    assert.equal(s.scripts.length,0);
    assert.equal(s.window.dataLayer,undefined);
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
