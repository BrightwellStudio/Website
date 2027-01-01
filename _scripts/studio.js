// Theme, ads and consent are handled by the existing site modules.
(() => {
 const root=document.documentElement;
 let preset;
 try {
   preset=sessionStorage.getItem('brightwell.lighting');
   root.dataset.paused=String(localStorage.getItem('brightwell.pauseMotion')==='yes');
 } catch {}
 root.dataset.lighting=['prism','aurora','dusk','original'].includes(preset)?preset:'prism';
 root.classList.add('js');
 // The preload and the visible tab must agree, including on reload or Back.
  const campaignVisit = [...new URLSearchParams(location.search).keys()].some(name =>
    name.startsWith('utm_') || ['ttclid','tt_test_id','fbclid'].includes(name));
  function productFromLink(previous) {
    const saved = history.state?.studioProduct;
    if (campaignVisit && (saved === 'life' || saved === 'shop')) return saved;
    if (location.hash === '#business-interest') return 'shop';
    if (location.hash === '#lifenook-interest') return 'life';
    if (campaignVisit && previous) return previous;
    return new URLSearchParams(location.search).get('product') === 'business' ? 'shop' : 'life';
  }
 // Start the chosen screen early without downloading both product screenshots.
 if (location.pathname === '/' || location.pathname === '/index.html') {
   const shop = productFromLink() === 'shop';
   const hero = document.createElement('link');
   hero.rel = 'preload';
   hero.as = 'image';
   hero.fetchPriority = 'high';
   hero.href = shop ? '/assets/business/dec30/inventory.webp' : '/assets/forest-mist/home.webp';
   document.head.append(hero);
 }
document.addEventListener('DOMContentLoaded', () => {
  const one = selector => document.querySelector(selector);
  const all = selector => document.querySelectorAll(selector);
  const presetButtons = all('[data-preset]');
  function highlightLook(){
    for (const button of presetButtons) {
      button.setAttribute('aria-pressed',String(button.dataset.preset === root.dataset.lighting));
    }
  }
  function rememberLook() {
    highlightLook();
    try { sessionStorage.setItem('brightwell.lighting',root.dataset.lighting); } catch {}
  }
  highlightLook();
  one('#lighting').addEventListener('click',()=>{
    setMenu(false);
    one('#light-panel').showModal();
  });
  for (const button of presetButtons) button.addEventListener('click',()=>{
    root.dataset.lighting = button.dataset.preset;
    rememberLook();
    refreshScenes();
    one('#light-panel').close();
  });
  // Preserve old homepage updates and the development gallery bookmarks.
  function oldBookmark(){
    const path = location.pathname.replace(/index\.html$/,'');
    const key = location.hash.slice(1);
    if(path !== '/development/' &&
       !(path === '/' && ['business-updates','lifenook-updates'].includes(key)))return;
    let page;
    if (['business-updates','preview-inventory','preview-production','preview-margin','preview-reports'].includes(key)) page='business';
    if (['lifenook-updates','preview-sound','preview-study','preview-books','preview-meals'].includes(key)) page='lifenook';
    if(page)location.replace('/development/'+page+'/'+location.search+location.hash);
  }
  oldBookmark();
  window.addEventListener('hashchange',oldBookmark);

  function drawLighting(scene,t,isHero,plan){
    const {ctx,width:w,height:h,particles} = scene;
    const dark = root.dataset.theme==='midnight';
    const look = root.dataset.lighting;
    const ribbon = look === 'aurora', dusk = look === 'dusk';
    const x = isHero ? (w < 851 && document.body.classList.contains('landing') ? w*.53 : w*.775) : w*.50;
    const y = isHero ? (w < 851 && document.body.classList.contains('landing') ? scene.y + 245 : h*.54) : h*.82;
    const radius = Math.min(800,w*.58,h*.84);
    const drift = Math.sin(t*.39);
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    if (ribbon) {
      halo(ctx,x+radius*.28,y*.8,radius*.88,dark?'#04645d99':'#40e3bd66');
      // Curving bands of colored light behind the real screens.
      if (!scene.ribbon || scene.ribbon.dark !== dark) {
        const curve=ctx.createLinearGradient(0,0,w,0);
        curve.addColorStop(0,'#00d59a00');
        curve.addColorStop(.39,'#00d59a00');
        curve.addColorStop(.59,dark?'#6a8eff':'#6ea4eb');
        curve.addColorStop(.86,dark?'#25ffc5':'#00b597');
        curve.addColorStop(1,dark?'#ccdfff':'#5f8def');
        scene.ribbon = {dark, curve};
      }
      ctx.strokeStyle=scene.ribbon.curve;
      for(let i=0;i<39;i++){
        const p=i/38;
        const offset=Math.sin(t*.39+p*3.2)*radius*.057;
        ctx.globalAlpha=(dark ? .054 : .088)*(1-p*.68);
        ctx.lineWidth=i%7===0?1.5:Math.max(3,radius*.064);
        ctx.beginPath();
        ctx.moveTo(-10,y+radius*.73);
        ctx.bezierCurveTo(w*.51,y+radius*(1.25-p*.71),x-radius*.43,y-radius*(1.09-p*.67)+offset,w+45,y-radius*(.19+p*.68)+offset);
        ctx.stroke();
      }
    } else if(dusk) {
      const a=x+radius*.13,b=y+radius*.03;
      const grad=ctx.createLinearGradient(0,b-radius*.57,0,b+radius*.54);
      grad.addColorStop(0,dark?'#38379b88':'#927bfc59');
      grad.addColorStop(.65,dark?'#99375a6b':'#ff957e99');
      grad.addColorStop(1,'#ffb58d00');
      ctx.fillStyle=grad;
      ctx.beginPath();
      ctx.arc(a,b,radius*.56,0,2*Math.PI);
      ctx.fill();
      halo(ctx,a+radius*.41,b+radius*.07,radius*.48,dark?'#ff684455':'#ffc88eba');
      for(let i=0;i<12;i++){
        ctx.lineWidth=i%4===0?1.4:.8;
        ctx.strokeStyle=dark?'#ffd7c839':'#6448ad42';
        ctx.beginPath();
        ctx.ellipse(a,b,radius*(.64+i*.032),radius*(.135+i*.035),-.47+.07*drift,0,2*Math.PI);
        ctx.stroke();
      }
      halo(ctx,a+radius*.45,b-radius*(.51+.04*drift),radius*.068,'#fff6d9ef');
    } else {
      halo(ctx,x,y,radius,'#4876ff56');
      const ax=isHero?scene.x:x, ay=isHero?scene.y:y;
      for(let i=0;i<9;i++){
        beam(ctx,ax,ay,(-w*.31+18*drift)*(1-plan),-ay-40,10+i*i*3,'#ffffff53');
      }
      const flash=ctx.createRadialGradient(ax,ay,0,ax,ay,86);
      flash.addColorStop(0,'#fffffff5');
      flash.addColorStop(1,'#ffffff00');
      ctx.fillStyle=flash;
      ctx.fillRect(ax-86,ay-86,172,172);
      for(let i=0;i<28;i++){
        const p=i/28;
        ctx.beginPath();
        ctx.lineWidth=i%5===0?1.55:.75;
        ctx.strokeStyle=i%5===0?'#ffffffc7':'#255bd139';
        ctx.moveTo(-5,h+20-p*80);
        ctx.bezierCurveTo(w*.53,h*(1.16-p*.14),w*.52,y+radius*(p*.45+.11)+drift*28,w+10,y+radius*(.53-p*.78+plan*.18));
        ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
    for(const star of particles){
      if(star.x<.46) continue;
      ctx.fillStyle=dark?'#dff4ff':'#fff';
      ctx.globalAlpha=.41+.36*Math.sin(t*.82+star.seed);
      ctx.beginPath();
      ctx.arc(w*star.x+drift*6,h*star.y,star.size,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }

  for(const stage of all('.price-story')) {
    const values = {estimate: [720,1029], 'higher-costs':[830,1186]};
    for (const button of stage.querySelectorAll('[data-example]')) {
      button.addEventListener('click', () => {
        const selection=button.dataset.example;
        const [cost,price]=values[selection];
        for(const other of stage.querySelectorAll('[data-example]')) other.setAttribute('aria-pressed',String(other===button));
        for(const shot of stage.querySelectorAll('[data-record]')) shot.hidden=shot.dataset.record!==selection;
        stage.querySelector('[data-price-cost]').textContent='$'+(cost/100).toFixed(2);
        stage.querySelector('[data-price-total]').textContent='$'+(price/100).toFixed(2);
      });
    }
  }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const landing = document.body.classList.contains('landing');
  const motion = one('#motion');
  const menuButton = one('#menu-button');

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function setMenu(open) {
    menuButton.setAttribute('aria-expanded', String(open));
    one('#menu').classList.toggle('open', open);
  }
  menuButton.addEventListener('click', () => {
    const open = !one('#menu').classList.contains('open');
    setMenu(open);
    if (open) one('#menu a').focus({preventScroll: true});
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.nav-inner')) setMenu(false);
  });
  document.addEventListener('click', event => {
    if (!menuButton.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && one('#menu').classList.contains('open')) {
      setMenu(false);
      menuButton.focus();
    }
  });
  matchMedia('(max-width: 1060px)').addEventListener('change', () => setMenu(false));

  window.addEventListener('brightwell-theme',refreshScenes);

  // Each product remembers its own last selected screenshot.
  const selected = {life: 'home', shop: 'inventory'};
  const productButtons = all('[data-product-choice]');
  function alignSwitch() {
    const active = one('[data-product-choice][aria-pressed=true]');
    const bar = one('.switch');
    bar.style.setProperty('--selection-offset', (active.offsetLeft - 4) + 'px');
    bar.style.setProperty('--selection-width', active.offsetWidth + 'px');
  }
  function showShot(view) {
    selected[root.dataset.product] = view;
    for (const shot of all('[data-shot]')) shot.hidden = shot.dataset.shot !== view;
    for (const button of all('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === selected[button.parentElement.dataset.group]));
    }
    const name = one('.shot:not([hidden]) a').dataset.title;
    one('#enlarge').setAttribute('aria-label', 'Enlarge ' + name + ' screen');
  }
  function syncProductPanels(key) {
    const shop=key==='shop';
    const business=one('#business');
    business.setAttribute('aria-labelledby',shop?'shop-today':'business-heading');
    if (shop && business.previousElementSibling !== one('.hero')) one('#lifenook').before(business);
    if (!shop && business.previousElementSibling !== one('.tools-section')) one('.tools-section').after(business);
  }
  // Keep campaign URLs intact. Ad eligibility and permission stay with the consent modules.
  function productURL(key) {
    const url = new URL(location.href);
    if(key==='shop') url.searchParams.set('product','business');
    else url.searchParams.delete('product');
    return url;
  }
  function chooseProduct(key) {
    if(root.dataset.product === key)return;
    if(campaignVisit){
      history.pushState({studioProduct:key},'');
      setProduct(key);
      return;
    }
    const url = productURL(key);
    if (url.hash && !['#top','#products'].includes(url.hash))url.hash='tour';
    history.pushState(null,'',url);
    setProduct(key);
  }
  function restoreProduct(event){
    const key=productFromLink(event && root.dataset.product);
    if(campaignVisit && history.state?.studioProduct !== key)
      history.replaceState({...history.state, studioProduct:key},'');
    if(key!==root.dataset.product)setProduct(key);
    else syncProductPanels(key);
    // Older profile links should land on the right waitlist even if that panel started hidden.
    const target = document.getElementById(location.hash.slice(1));
    if(target?.dataset.join === key) {
      // A later in-page link replaces the old interest hash. Retain its product.
      if (!campaignVisit) history.replaceState(history.state,'',productURL(key));
      target.scrollIntoView({block:'center',behavior:'instant'});
    }
  }

  function setProduct(key) {
    root.dataset.product = key;
    for (const button of productButtons) button.setAttribute('aria-pressed', String(button.dataset.productChoice === key));
    for (const area of all('[data-copy], [data-group]')) area.hidden = (area.dataset.copy || area.dataset.group) !== key;
    syncProductPanels(key);
    showShot(selected[key]);
    alignSwitch();
    refreshScenes();
  }
  for (const button of productButtons) button.addEventListener('click', () => chooseProduct(button.dataset.productChoice));
  for (const button of all('[data-view]')) button.addEventListener('click', () => showShot(button.dataset.view));
  if (landing) {
  new ResizeObserver(alignSwitch).observe(one('.switch'));
  document.fonts.ready.then(alignSwitch);
  alignSwitch();
  }

  const viewer = one('#viewer');
  const scroller = one('.scroll-image');
  const fullImage = scroller.querySelector('img');
  const zoom = one('#zoom');
  function setZoom(expanded) {
    scroller.classList.toggle('full', expanded);
    zoom.textContent = expanded ? 'Fit width' : 'Zoom in';
    scroller.scrollTo(0,0);
    // Point a narrow screen at the relevant column. Keep the full image pannable.
    const focus = {
      'estimate.webp':[835,192],
      'higher-costs.webp':[1038,179],
      'community.webp':[272,100],
      'workflows.webp':[267,90]
    }[viewer.dataset.focus];
    if(expanded && focus && window.innerWidth < 760){
      const source=fullImage.src;
      fullImage.decode().then(()=>{
        if(!viewer.open || fullImage.src!==source || !scroller.classList.contains('full'))return;
        const ratio=fullImage.clientWidth/fullImage.naturalWidth;
        scroller.scrollTo(focus[0]*ratio,focus[1]*ratio);
      }).catch(()=>{});
    }
  }
  function openImage(link) {
    const source = link.querySelector('img');
    viewer.classList.toggle('landscape', link.classList.contains('wide'));
    one('#view-title').textContent = link.dataset.title;
    fullImage.alt = source?.alt || link.dataset.title;
    fullImage.src = source?.src || link.href;
    scroller.querySelector('.plan-reading')?.remove();
    const guide = link.closest('.plan-info')?.dataset.for;
    viewer.classList.toggle('guide-view', Boolean(guide));
    if(guide) scroller.append(one('#guide-'+guide).content.cloneNode(true));
    viewer.showModal();
    syncLoops();
    refreshScenes();
    viewer.classList.toggle('shop-view',link.classList.contains('shop-screen'));
    viewer.dataset.focus = link.getAttribute('href').split('/').pop();
    setZoom(viewer.classList.contains('shop-view') && window.innerWidth < 760);
  }
  one('#enlarge')?.addEventListener('click', () => openImage(one('.shot:not([hidden]) a')));
  for (const link of all('.open-image')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || !viewer.showModal) return;
      event.preventDefault();
      openImage(link);
    });
  }
  zoom.addEventListener('click', () => setZoom(!scroller.classList.contains('full')));
  for (const button of all('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
  for (const panel of all('#viewer, #light-panel')) {
    panel.addEventListener('click', event => {
      if (event.target !== panel) return;
      const rect = panel.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
    });
  }

  if (landing) {
  let clearMessage;
  one('#copy-email').addEventListener('click', async () => {
    const status = one('#copy-status');
    try {
      await navigator.clipboard.writeText('hello@brightwell.studio');
      status.textContent = 'Address copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(one('#copy-email'));
      status.textContent = 'Address selected. Use Copy to save it.';
    }
    clearTimeout(clearMessage);
    clearMessage = setTimeout(() => { status.textContent = ''; },3500);
  });

  // No account information: the demos exist only for this page view.
  const tasks = all('#day input[type="checkbox"]');
  function showChecklist() {
    one('#done').value = Array.from(tasks).filter(task=>task.checked).length + ' of ' + tasks.length + ' done';
  }
  for (const task of tasks) task.addEventListener('change', showChecklist);
  window.addEventListener('pageshow', showChecklist);
  showChecklist();
  let jars = 10;
  function updateBatch(change) {
    jars = Math.min(20,Math.max(1,jars + change));
    const capacity = Math.floor(2400 / 200);
    const count = Math.min(jars,capacity,14);
    one('#less').disabled = jars === 1;
    one('#more').disabled = jars === 20;
    one('#number').value = jars;
    one('#result strong').textContent = count + (count === 1 ? ' candle' : ' candles') + ' · $' + count * 5 + ' in materials';
    one('#result span').textContent = jars < 12 ?
      (12 - jars) + (jars === 11 ? ' more jar' : ' more jars') + ' needed.' :
      jars === 12 ? 'Order covered. All jars and wax used.' : 'Order covered. Wax limits this batch to 12.';
  }
  one('#less').addEventListener('click', () => updateBatch(-1));
  one('#more').addEventListener('click', () => updateBatch(1));
  updateBatch(0);
  const tour = one('#tour');
  for (const button of all('[data-tour]')) button.addEventListener('click', () => {
    tour.open = true;
    chooseProduct(button.dataset.tour);
    const selectedButton = one('[data-product-choice][aria-pressed=true]');
    selectedButton.focus({preventScroll:true});
    tour.scrollIntoView({block:'start'});
  });
  tour.addEventListener('toggle', () => {
    if (tour.open) { alignSwitch(); refreshScenes(); }
  });
  function revealDeepLink() {
    const target = document.getElementById(location.hash.slice(1));
    if (target && target !== tour && tour.contains(target)) {
      tour.open = true;
      if (target.closest('#business')) setProduct('shop');
      if (target.closest('#lifenook,.tools-section')) setProduct('life');
      target.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  window.addEventListener('hashchange',revealDeepLink);
  window.addEventListener('pageshow',revealDeepLink);

  }
  function revealOnce(selector, threshold) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < threshold) continue;
        entry.target.classList.add('seen');
        observer.unobserve(entry.target);
      }
    }, {threshold});
    for (const section of all(selector)) observer.observe(section);
  }
  revealOnce('.reveal', .1);
  // Decorative loops can sleep offscreen. One-time reading cues still use revealOnce.
  const sky = one('.nook-stars');
  if (sky) {
    const points = document.createDocumentFragment();
    const count = Math.min(92, Math.max(36, Math.round(innerWidth / 16)));
    for (let i=0; i<count; i++) {
      const star = document.createElement('i');
      star.style.left = Math.random()*100 + '%';
      star.style.top = Math.random()*96 + '%';
      star.style.animationDelay = -Math.random()*8 + 's';
      star.style.animationDuration = (4 + Math.random()*6) + 's';
      points.append(star);
    }
    sky.append(points);
  }
  const loopZones = all('.nook-stars, .notes, .fan, .diagram');
  const inView = new Set();
  function syncLoops() {
    for (const zone of loopZones) {
      zone.classList.toggle('in-frame', !document.hidden && !viewer.open && inView.has(zone));
    }
  }
  viewer.addEventListener('close', () => {
    syncLoops();
    refreshScenes();
  });
  const loops = new IntersectionObserver(entries => {
    for(const {target, isIntersecting} of entries) {
      if(isIntersecting) {
        target.classList.add('seen');
        inView.add(target);
      } else inView.delete(target);
    }
    syncLoops();
  });
  for(const zone of loopZones) loops.observe(zone);
  document.addEventListener('visibilitychange',syncLoops);
  function openPrice() {
    const question = document.getElementById(location.hash.slice(1));
    if (question?.matches('details.plan-faq')) question.open = true;
  }
  openPrice();
  window.addEventListener('hashchange', openPrice);


  // Paint only behind the product. The supplied screenshots stay in ordinary image elements.
  const scenes = [one('#rays'), one('#spot')].filter(Boolean).map(canvas => ({
    canvas, ctx: canvas.getContext('2d'), visible: false, particles: [], width:0, height:0
  })).filter(scene => scene.ctx);
  function stopped() {
    return reduce.matches || root.dataset.paused === 'true';
  }
  function sizeScene(scene) {
    const {canvas,ctx} = scene;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(1.5,devicePixelRatio || 1);
    if (width !== scene.width || height !== scene.height || ratio !== scene.ratio) {
      scene.ratio = ratio;
      scene.wave = null;
      scene.ribbon = null;
      scene.width = width;
      scene.height = height;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      const count = Math.round(Math.min(width, 1800) / 6);
      scene.particles = Array.from({length:count}, () => ({
        x:Math.random(), y:Math.random(), seed:Math.random() * 6.28, size:.4 + Math.random() ** 4 * 1.6
      }));
    }
    if (canvas.id === 'rays') {
      const target = one('.phone-stage, .mast-mark').getBoundingClientRect();
      const origin = canvas.getBoundingClientRect();
      scene.x = target.left - origin.left;
      scene.y = target.top - origin.top;
    } else {
      const target = one('#contact .primary').getBoundingClientRect();
      scene.x = width / 2;
      scene.y = target.top + target.height / 2 - canvas.getBoundingClientRect().top;
    }
  }

  function halo(ctx,x,y,radius,color) {
    const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,'rgba(36,68,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }

  function beam(ctx,x,y,dx,dy,spread,color) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(dy,dx));
    const length = Math.hypot(dx,dy);
    const gradient = ctx.createLinearGradient(0,0,length,0);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,'rgba(94,110,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0,-2);
    ctx.lineTo(length,-spread);
    ctx.lineTo(length,spread);
    ctx.lineTo(0,2);
    ctx.fill();
    ctx.restore();
  }
  let blueprint = 0;
  function paint(scene,t) {
    const {ctx,width:w,height:h,x,y} = scene;
    if (!w || !h) return;
    const top = scene.canvas.id === 'rays';
    const target = root.dataset.product === 'shop' ? 1 : 0;
    if (top) {
      const difference = target - blueprint;
      blueprint = stopped() || Math.abs(difference) < .005 ? target : blueprint + difference * .24;
    }
    const drift = Math.sin(t * .75);
    ctx.clearRect(0,0,w,h);
    if (root.dataset.lighting !== 'original' && (root.dataset.lighting !== 'prism' || root.dataset.theme === 'light')) {
      drawLighting(scene, t, top, blueprint);
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    if (top) {
      const mobile = w < 851;
      const length = mobile ? w * .4 : w * .34;
      const height = mobile ? 250 : y + 100;
      const angle = (1 - blueprint) * (-length + 12 * drift);
      for (let j=0; j<10; j++) {
        beam(ctx,x,y,angle-j*3,-height,8+j*j*2,'rgba(85,117,255,.055)');
      }
      beam(ctx,x,y,angle,-height,5,'rgba(186,215,255,.25)');
      halo(ctx,x,y,190,'rgba(80,116,251,.48)');
      halo(ctx,x,y,41,'rgba(211,234,255,.85)');
      beam(ctx,x,y,-94,0,2,'#adc8ffe0');
      beam(ctx,x,y,4,136,3,'#7da6ffdc');
      // A fan of fine light traces passes behind the screen and straightens for inventory.
      const center = y + (mobile ? 420 : 410);
      // All 34 traces use the same colors until the canvas changes size.
      if (!scene.wave) {
        const wave = ctx.createLinearGradient(0,0,w,0);
        wave.addColorStop(0,'rgba(106,145,255,.18)');
        wave.addColorStop(.38,'rgba(91,113,246,.035)');
        wave.addColorStop(.85,'rgba(128,148,249,.46)');
        wave.addColorStop(1,'rgba(136,195,255,.15)');
        scene.wave = wave;
      }
      ctx.strokeStyle = scene.wave;
      for (let j=0;j<34;j++) {
        const phase = j/34;
        const lift = 32 * Math.sin(t*.45 + phase*2);
        const fall = h * .23;
        const start = center + (mobile ? 0 : h*.33) + phase*86;
        const end = center + (phase-.5)*150 - fall * (1 - blueprint);
        ctx.lineWidth = j%8===0 ? 1.45 : .6;
        ctx.beginPath();
        ctx.moveTo(-2,start);
        if (blueprint > 0) {
          ctx.globalAlpha = blueprint;
          ctx.lineTo(w*.46,start);
          ctx.lineTo(w*.59,end);
          ctx.lineTo(w,end);
          ctx.stroke();
        }
        if (blueprint < 1) {
          ctx.globalAlpha = 1 - blueprint;
          ctx.beginPath();
          ctx.moveTo(-2,start);
          ctx.bezierCurveTo(w*.30,start-fall*1.45+phase*280+lift,w*.57,center+fall*1.9-phase*250,w+1,end+lift);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    } else {
      const floor = h + 36;
      for (let j=0;j<17;j++) {
        const wobble = Math.sin(t*.67+j)*10;
        beam(ctx,x+wobble,floor,Math.sin(j)*48,-(floor-y+95),j*13+15,'rgba(85,110,255,.05)');
      }
      halo(ctx,x,y,166+8*drift,'rgba(100,130,255,.45)');
      halo(ctx,x,y+22,74,'rgba(178,204,255,.61)');
    }
    for (const p of scene.particles) {
      const xx = p.x*w + 6*Math.sin(t*.3+p.seed);
      const yy = ((p.y*h - t*p.size*4) % h + h) % h;
      const inText = top && xx<x-55 && yy<y+530 && yy>90;
      const alpha = (.4+.35*Math.sin(p.seed+t*.65)) * (inText ? .2 : .8);
      ctx.fillStyle='rgba(172,209,255,' + alpha + ')';
      ctx.beginPath();
      ctx.arc(xx,yy,p.size,0,Math.PI*2);
      ctx.fill();
      if(p.size>1.75 && !inText) halo(ctx,xx,yy,10,'rgba(105,152,255,.2)');
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  let elapsed = 0;
  let frame = 0;
  let lastTime = 0;
  function drawLoop(time) {
    if (time-lastTime>=32) {
      elapsed += Math.min(time-lastTime,75)/1000;
      lastTime=time;
      for (const scene of scenes) if (scene.visible) paint(scene,elapsed);
    }
    frame=requestAnimationFrame(drawLoop);
  }
  function refreshScenes() {
    cancelAnimationFrame(frame);
    if (document.hidden || viewer.open) return;
    for (const scene of scenes) {
      if (!scene.visible) continue;
      sizeScene(scene);
      paint(scene,elapsed);
    }
    if (!stopped() && scenes.some(scene=>scene.visible)) frame=requestAnimationFrame(drawLoop);
  }
  function updateMotion() {
    const resuming = motion.dataset.off === 'true' && !stopped();
    motion.disabled = reduce.matches;
    motion.dataset.off = String(stopped());
    motion.title = reduce.matches ? 'Reduced motion is on' : stopped() ? 'Play motion' : 'Pause motion';
    motion.setAttribute('aria-label',motion.title);
    // The CSS rules restart when motion is re-enabled. Skip already seen
    // introductions so text stays visible while the decorative loops resume.
    if (resuming) {
      for (const animation of document.getAnimations()) {
        if (animation.animationName && animation.effect.getTiming().iterations === 1) animation.finish();
      }
    }
    refreshScenes();
  }
  motion.addEventListener('click', () => {
    root.dataset.paused = String(root.dataset.paused !== 'true');
    save('brightwell.pauseMotion', root.dataset.paused === 'true' ? 'yes' : 'no');
    updateMotion();
  });
  reduce.addEventListener('change',updateMotion);
  document.addEventListener('visibilitychange',refreshScenes);
  const resize = new ResizeObserver(refreshScenes);
  const watch = new IntersectionObserver(entries => {
    for (const entry of entries) {
      scenes.find(scene=>scene.canvas===entry.target).visible=entry.isIntersecting;
    }
    refreshScenes();
  });
  for (const scene of scenes) {
    resize.observe(scene.canvas);
    watch.observe(scene.canvas);
  }
  document.fonts.ready.then(refreshScenes);
  updateMotion();

  if (landing) {
    restoreProduct();
    window.addEventListener('popstate',restoreProduct);
  }
});
})();
