// Browser layout for social exports. Only local site assets, with the same logo,
// variable fonts and development captures used on the public-facing pages.
const fs = require('node:fs');
const logo = fs.readFileSync('index.html','utf8').match(/<svg [^>]*class="studio-logo"[\s\S]*?<\/svg>/)[0].replace(/<rect [^>]*\/>/,'');
const css = fs.readFileSync(fs.readFileSync('index.html','utf8').match(/href="(assets\/prism\.[0-9a-f]+\.css)"/)[1],'utf8').split('*{box-sizing')[0].replaceAll('url("fonts/','url("assets/fonts/');
const shots = {
  planner:['2026-12-27/android-planner',1080],
  reading:['2026-12-27-preview/reading-nook',1080],
  inventory:['2026-12-27-preview/business-inventory',390],
  report:['2026-12-27-preview/business-report',1060],
};
function crop(key, x, y, width, output, height, radius) {
  const [path,natural]=shots[key], s=output/width;
  return `<div class="crop" style="width:${output}px;height:${height}px;border-radius:${radius}px"><img src="assets/development/${path}.png" alt="" style="width:${s*natural}px;left:${-x*s}px;top:${-y*s}px"></div>`;
}
function phone(key, x, y, w, h, angle=0) {
  const src={planner:[0,365,1080],reading:[0,368,1080],inventory:[17,102,356]}[key];
  return `<div class="phone" style="left:${x}px;top:${y}px;transform:rotate(${angle}deg)"><div>${crop(key,...src,w,h,31)}</div></div>`;
}
function floating(key,x,y,w,angle=0) {
  const [sx,sy,sw,sh,rad]={inventory:[30,365,330,192,14],planner:[3,383,1074,608,24],report:[1,1,252,134,17],reading:[43,974,994,588,20]}[key];
  return `<div class="float ${key}" style="left:${x}px;top:${y}px;transform:rotate(${angle}deg)">${crop(key,sx,sy,sw,w,Math.round(w*sh/sw),rad*w/(key==='inventory'?330:360))}</div>`;
}
// Build an original elliptical constellation using a deterministic spiral on a sphere.
// Light stays concentrated at the edge of the product area.
function sky(amber) {
  const mint=amber?'#ffbd50':'#56e8fc', gold=amber?'#68d9ff':'#ffc866';
  const pts=[],lines=[],stars=[];
  const N=182;
  for(let i=0;i<N;i++){
    const a=i*2.39996323, z=1-2*(i+.5)/N,r=Math.sqrt(1-z*z);
    const x=r*Math.cos(a), y=r*Math.sin(a);
    pts.push([x*289,y*289,z*289]);
  }
  for(const [i,[x,y,z]] of pts.entries()){
    const c=y>.42*x+55?gold:mint;
    for(const [u,v,w] of pts.slice(i+1)){
      const d=Math.hypot(x-u,y-v,z-w);
      if(d<99)lines.push(`<path d="M${x} ${y} L${u} ${v}" stroke="${c}" stroke-width=".85" opacity="${.024+.16*(z+289)/578}"/>`);
    }
    if(z>-30)stars.push(`<circle cx="${x}" cy="${y}" r="${i%4===1?1.6:1.05}" fill="${c}" opacity="${i%4===1?.89:.39}"/>`+
    (i%4===1?`<circle cx="${x}" cy="${y}" r="8" fill="url(#flare)" opacity=".63" style="color:${c}"/>`:''));
  }
  return `<svg class="sky" viewBox="0 0 1200 600"><defs>
    <radialGradient id="flare"><stop stop-color="#ecffff"/><stop offset=".18" stop-color="${mint}" stop-opacity=".52"/><stop offset="1" stop-color="${mint}" stop-opacity="0"/></radialGradient>
    <linearGradient id="ray"><stop stop-color="${mint}" stop-opacity=".1"/><stop offset=".12" stop-color="${mint}" stop-opacity=".72"/><stop offset=".5" stop-color="${mint}" stop-opacity=".05"/><stop offset=".93" stop-color="${gold}" stop-opacity=".85"/><stop offset="1" stop-color="${gold}" stop-opacity="0"/></linearGradient>
    </defs><g transform="translate(959 311) rotate(-14)">${lines.join('')}${stars.join('')}
    <ellipse rx="361" ry="133" transform="rotate(-14)" fill="none" stroke="url(#ray)" stroke-width="1.4"/>
    <ellipse rx="342" ry="140" transform="rotate(-18)" fill="none" stroke="url(#ray)" stroke-width=".6"/>
    </g></svg>`;
}
const styles=css+`
*{box-sizing:border-box}
body{margin:0;overflow:hidden;font-family:"Source Sans 3";color:#f6f9ff;background:#080e1b}
main{--c:97,217,235;--g:255,193,82;position:relative;isolation:isolate;overflow:hidden;width:1200px;height:600px;background:
 radial-gradient(ellipse 35% 70% at 79% 33%,rgba(var(--c),.29),transparent 73%),
 radial-gradient(ellipse 29% 53% at 88% 85%,rgba(var(--g),.2),transparent 80%),
 radial-gradient(ellipse 70% 80% at 54% -25%,#1d3156,transparent 85%),linear-gradient(115deg,#10182a 0%,#080e1b 45%,#081021)}
main.gold{--c:255,190,73;--g:97,217,235}
main:before{content:"";position:absolute;inset:0;background:linear-gradient(#badaff0b 1px,transparent 1px),linear-gradient(90deg,#badaff0b 1px,transparent 1px);background-size:58px 58px;mask-image:linear-gradient(205deg,#0009 15%,transparent 74%)}
.sky,.phone,.float,.copy{position:absolute}
.sky{inset:0}
.copy{left:77px;top:96px}
.logo{display:flex;gap:13px;align-items:center;font-size:35px;font-weight:650;letter-spacing:-1.27px}
.studio-logo{width:59px;margin-left:-5px;filter:drop-shadow(0 2px 14px #15afcb27)}
h1{font-size:101px;line-height:1;letter-spacing:-.05em;font-weight:540;margin:39px 0 0 -4px;white-space:nowrap}
em{display:table;margin:15px 0 0 0;font:italic 400 84px/1.05 Newsreader;letter-spacing:-.044em;padding:0 14px 0 30px;margin-left:-30px;color:transparent;background:linear-gradient(109deg,#b2f5fa 1%,#61d9eb 51%,#72adff 106%);background-clip:text}
.gold em{background-image:linear-gradient(110deg,#ffe5ae,#ffca65 51%,#ffa964)}
p{font-size:31px;line-height:1.2;letter-spacing:-.42px;color:#bacbdd;margin:23px 0 0;font-weight:440}
.crop{position:relative;overflow:hidden}
.crop img{position:absolute;display:block}
.phone{padding:3px;border-radius:43px;background:linear-gradient(120deg,#657a8e 0%,#c1d6dc 7%,#334457 20%,#050a11 45%,#91a0aa 83%,#223141 91%,#70869b);box-shadow:0 0 0 1px #060e1a,0 26px 45px #000a,0 0 45px rgba(var(--c),.12)}
.phone>div{padding:8px;border-radius:40px;background:#080b10;box-shadow:0 0 0 1px #070c14, inset 0 0 0 1px #2f373e}
.phone:before,.phone:after{content:"";position:absolute;left:-3px;width:3px;height:47px;border-radius:3px 0 0 3px;background:linear-gradient(#8fa2b8,#1a212c);top:121px}
.phone:after{top:179px;height:38px}
.float{border-radius:22px;filter:drop-shadow(0 16px 21px #01081598)}
.float .crop{box-shadow:0 0 0 1.5px #fff4,0 4px 8px #09112c59}
.inventory .crop{box-shadow:0 0 0 1.5px #9eddef6b,0 4px 8px #09112c59}
`;
module.exports=({first,second,caption,art,amber=false,size=101,ital=84})=>{
 const scene={
  duo:()=>phone('reading',842,53,260,478,-2)+floating('inventory',744,350,320,0),
  day:()=>phone('planner',843,52,258,475,0)+floating('inventory',743,328,337,0),
  dev:()=>floating('reading',735,87,353,-6)+floating('inventory',813,299,325,5),
  life:()=>phone('reading',793,51,263,483,0),
  shop:()=>phone('inventory',826,52,268,482,0)+floating('report',720,405,245),
  mark:()=>`<div style="position:absolute;left:798px;top:168px;filter:drop-shadow(0 0 30px #0a91aa77)">${logo.replace('studio-logo','large').replace('<svg ','<svg width="270" ')}</div>`
 };
 return `<!doctype html><meta charset="utf-8"><style>${styles}</style><main class="${amber?'gold':''}">${sky(amber)}<div class="copy"><div class="logo">${logo}Brightwell Studio</div><h1 style="font-size:${size}px"><span>${first}</span><em style="font-size:${ital}px">${second}</em></h1><p>${caption}</p></div>${scene[art]()}</main>`;
};
