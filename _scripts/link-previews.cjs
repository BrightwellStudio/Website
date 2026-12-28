// Run after social-cards.cjs to select the artwork and write static head tags.
// Product pages reuse the same verified development sections and navigation.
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
function productPage(key,title,summary){
 const dev=fs.readFileSync('development/index.html','utf8');
 const start=dev.indexOf('<section id="'+key+'-updates"');
 assert.ok(start>0);
 const section=dev.slice(start,dev.indexOf('</section>',start)+10);
 assert.match(section,/class="update-actions"/);
 const heading=key==='lifenook'?'Your LifeNook':'Business management platform';
 const body=`<main id="main">
<section class="updates-hero">
  <div class="wrap">
    <p class="eyebrow">In private development</p>
    <h1>${heading}</h1>
    <div class="product-jumps">
      <a href="../#${key}">Product overview <span aria-hidden="true">→</span></a>
      <a href="./" aria-current="page">All updates <span aria-hidden="true">→</span></a>
    </div>
  </div>
</section>
${section}
</main>`;
 return dev.replace(/<main[\s\S]*?<\/main>/,()=>body)
    .replace(/<title>[^<]*<\/title>/,'<title>'+esc(title)+'</title>')
    .replace(/<meta name="description" content="[^"]+">/,'<meta name="description" content="'+esc(summary)+'">')
    .replaceAll('="../','="../../')
    .replaceAll('href="./" aria-current="page"','href="../"')
    .replace(/<link rel="canonical" href="[^"]+">/,'<link rel="canonical" href="'+origin+'development/'+key+'/">');
}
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
   const og={type:route.startsWith('blog/')&&key!=='blog'?'article':'website',site_name:'Brightwell Studio',title,description:desc,url:origin+route,image,'image:type':'image/png','image:width':'1200','image:height':'600','image:alt':alt};
   const x={card:'summary_large_image',site:'@BrightwellDev',title,description:desc,image,'image:alt':alt};
   const tags=(obj,attr,prefix)=>Object.entries(obj).map(([k,v])=>'<meta '+attr+'="'+prefix+':'+k+'" content="'+esc(v)+'">').join('\n');
   const markup=tags(og,'property','og')+'\n'+tags(x,'name','twitter');
   const file=route+'index.html';
   const page=['lifenook','business'].includes(key)?productPage(key,title,desc):fs.readFileSync(file,'utf8');
   const clean=page.replace(/^[ \t]*<meta (?:property="og:|name="twitter:)[^>]+>\r?\n/gm,'');
   assert.match(clean,/<link rel="canonical"/);
   if(route)fs.mkdirSync(route,{recursive:true});
   fs.writeFileSync(file,clean.replace(/^[ \t]*<link rel="canonical"/m,markup+'\n  <link rel="canonical"'));
   console.log(file,filename,png.length);
 }
}
if(require.main===module)apply(process.argv[2]||'assets/social');
module.exports={pages,productPage};
