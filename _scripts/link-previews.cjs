// Run after social-cards.cjs to select the artwork and write static head tags.
// The two product pages now own their body content. Only refresh metadata.
// They are direct share links outside the sitemap, like the existing section links.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const origin='https://brightwell.studio/';
const pages=[
  ['','home','Brightwell Studio | Product previews',
    'Meet Your LifeNook and our small business platform. Both are in development. Explore the previews and join a waitlist.',
    'Brightwell Studio. Plan your day. Run your business. Your LifeNook’s mobile planner and a sample candle inventory, both in development.'],
  ['development/','development','What we’re testing | Brightwell Studio',
    'See real development screens for Your LifeNook and our business platform, from a reading companion to inventory and production.',
    'Brightwell Studio. What we’re testing. The reading companion by the fire and a sample candle stock count in development.'],
  ['development/lifenook/','lifenook','Your LifeNook in development | Brightwell Studio',
    'Explore our daily planner in development, with reading, study, meal planning and quiet time. See the Android previews and join the waitlist.',
    'Your LifeNook. Time to unwind. An Android development preview of the reading companion beside a fireplace.'],
  ['development/business/','business','Business tools for makers | Brightwell Studio',
    'Explore a small business platform in development for inventory, production and costing. See the previews and join the business waitlist.',
    'Business tools for makers. Development previews of inventory for a sample lavender candle and a sample net sales report.'],
  ["blog/market-day-costs/","blog","Where did Saturday’s $600 go?","A $600 market day leaves $245 after four costs. A candle shop example shows how to decide whether to book the booth again.","From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses."],
  ["blog/candle-pricing/","blog","Wax went up 80 cents. Would you change the price of a candle?","An extra 80 cents in wax changes what you keep from each candle. Compare three prices and see how each one affects your margin.","From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses."],
  ["blog/when-stock-sells-out/","blog","The best seller can hide in an empty box","Vanilla sold more, but lavender sold out by 10 a.m. Three notes can help you decide what to bring to your next market.","From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses."],
  ["blog/goals-for-2027/", "blog", "My goals for 2027 at Brightwell Studio", "A new phone, a dozen candles and the tests I want both products to pass this year.", "From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses."],
  ["blog/wrapping-up-2026/", "blog", "Wrapping up 2026: the first few weeks of Brightwell", "What starting a software company in Mississippi taught me about the little things people notice.", "From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses."],
  ['blog/','blog','From the studio | Brightwell Studio',
    'Notes from Justin on building Your LifeNook and software for small businesses.',
    'From the studio. Brightwell Studio’s prism mark and notes on building software for everyday life and small businesses.'],
  ['blog/building-practical-software-for-small-businesses-and-everyday-life/','building','Building practical software | Brightwell Studio',
    'Why we started work on Your LifeNook and a small business platform, and the everyday problems behind both products.',
    'Building practical software. The Reading Nook companion and sample candle inventory from two products in development.'],
  ['blog/features-implementation-and-the-learning-curve/','learning','The learning curve | Brightwell Studio',
    'What the early weeks of building two products taught us about features, implementation and testing.',
    'The learning curve. Development screenshots of the reading companion and a sample stock count for lavender candles.'],
  ['privacy/','privacy','Privacy policy | Brightwell Studio',
    'How Brightwell Studio handles information submitted through our website and waitlists.',
    'Brightwell Studio privacy policy. How the studio handles your information.'],
  ['terms/','terms','Terms of use | Brightwell Studio',
    'Read the terms for using the Brightwell Studio website and waitlists.',
    'Brightwell Studio terms of use for the website and waitlists.']
];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function apply(input){
 const dest='assets/social';
 fs.mkdirSync(dest,{recursive:true});
 for(const [route,key,title,desc,alt] of pages) {
   const current=path.resolve(input)===path.resolve(dest) && fs.readFileSync(route+'index.html','utf8').match(/<meta name="twitter:image" content="https:\/\/brightwell\.studio\/(assets\/social\/[a-z]+\.[a-f0-9]{12}\.png)">/);
   const png=fs.readFileSync(path.resolve(input)===path.resolve(dest) ? current[1] : path.join(input,key+'.png'));
   assert.ok(png.length<5000000 && png.readUInt32BE(16)===1200 && png.readUInt32BE(20)===600);
   const version=createHash('sha256').update(png).digest('hex').slice(0,12);
   const filename=dest+'/'+key+'.'+version+'.png';
   if(fs.existsSync(filename)) assert.ok(fs.readFileSync(filename).equals(png));
   else fs.writeFileSync(filename,png);
   const image=origin+filename;
   const og={type:route.startsWith('blog/')&&route!=='blog/'?'article':'website',site_name:'Brightwell Studio',title,description:desc,url:origin+route,image,'image:type':'image/png','image:width':'1200','image:height':'600','image:alt':alt};
   const x={card:'summary_large_image',site:'@BrightwellDev',title,description:desc,image,'image:alt':alt};
   const tags=(obj,attr,prefix)=>Object.entries(obj).map(([k,v])=>'<meta '+attr+'="'+prefix+':'+k+'" content="'+esc(v)+'">').join('\n');
   const markup=tags(og,'property','og')+'\n'+tags(x,'name','twitter');
   const file=route+'index.html';
   const page=fs.readFileSync(file,'utf8');
   const clean=page.replace(/^[ \t]*<meta (?:property="og:|name="twitter:)[^>]+>\r?\n/gm,'');
   assert.match(clean,/<link rel="canonical"/);
   if(route)fs.mkdirSync(route,{recursive:true});
   fs.writeFileSync(file,clean.replace(/^[ \t]*<link rel="canonical"/m,markup+'\n  <link rel="canonical"'));
   console.log(file,filename,png.length);
 }
}
if(require.main===module)apply(process.argv[2]||'assets/social');
module.exports={pages};
