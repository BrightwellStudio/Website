// Run from the website root, using the existing browser QA installation.
// node _scripts/social-cards.cjs ../Card-exports
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path'), fs=require('node:fs');
const layout=require('./card-layout.cjs');
const out=path.resolve(process.argv[2] || '../Card-exports');
const home={first:'Plan your day.',second:'Run your business.',caption:'A daily planner and a business platform,<br>both in development.'};
const cards={
 home:{...home,art:'day'},
 development:{first:'What we’re',second:'testing.',caption:'A closer look at our two products<br>in development.',art:'dev',size:96,ital:97},
 lifenook:{first:'Your LifeNook',second:'Time to unwind.',caption:'A planner for daily routines, study<br>and quiet time. In development.',art:'life',size:94},
 business:{first:'Business tools',second:'for makers.',caption:'Inventory, production and costing<br>in one platform. In development.',art:'shop',size:94,ital:98,amber:true},
 blog:{first:'From the',second:'studio.',caption:'Notes on building software for<br>daily life and small businesses.',art:'mark',ital:104},
 privacy:{first:'Privacy',second:'policy.',caption:'How Brightwell Studio handles<br>your information.',art:'mark',size:96},
 terms:{first:'Terms',second:'of use.',caption:'Terms for using the Brightwell Studio<br>website and waitlists.',art:'mark',size:97,amber:true},
 building:{first:'Building',second:'practical software.',caption:'Why we started work on two tools<br>for everyday life and small business.',art:'dev'},
 learning:{first:'The learning',second:'curve.',caption:'What we’ve learned so far building<br>our first two products.',art:'duo',ital:99}
};
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,chromiumSandbox:true});
 try {
 const p=await browser.newPage({viewport:{width:1200,height:600},deviceScaleFactor:1});
 await p.route(/^https?:/,r=>r.abort());
 await p.goto(pathToFileURL(path.resolve('index.html')).href);
 for(const [name,card] of Object.entries(cards)){
   await p.setContent(layout(card));
   const bounds=await p.evaluate(async()=>{
     await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready;
     const coords=el=>{const {left,top,right,bottom}=el.getBoundingClientRect();return [left,top,right,bottom].map(Math.round)};
     if([...document.fonts].filter(f=>f.status==='loaded').length<2) throw Error('Required typefaces did not load');
     return [...document.querySelectorAll('.logo,h1 span,em,p,.phone,.float')].map(coords);
   });
   if(bounds.some(([left,top,right,bottom])=>left<40 || top<40 || right>1150 || bottom>560)) throw Error('Check crop safety for '+name);
   console.log('Rendered',name);
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
