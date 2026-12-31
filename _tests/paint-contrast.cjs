// Render with and without text. Read the two PNGs on an isolated about:blank
// canvas, so gradients, canvas lighting, overlays and the real font are included.
// No image library, remote requests or capture of applicant data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Executed in the browser. Only change the foreground between captures.
function prepare(selectors) {
  const paused = document.getAnimations().filter(a => a.playState === 'running');
  paused.forEach(a => a.pause());
  // Freeze the actual canvas at this moment, without changing the motion switch.
  const restore = [];
  for (const canvas of document.querySelectorAll('canvas')) {
    const r = canvas.getBoundingClientRect();
    if (!canvas.width || r.bottom < 0 || r.top >= innerHeight) continue;
    const frame = canvas.cloneNode(false);
    frame.getContext('2d').drawImage(canvas, 0, 0);
    canvas.replaceWith(frame);
    restore.push(() => frame.replaceWith(canvas));
  }
  const targets = [], mask = new Set();
  for (const [label, selector] of Object.entries(selectors)) {
    for (const el of document.querySelectorAll(selector)) {
      // Chromium can return rectangles for closed disclosure contents.
      if (el.closest('details:not([open])') && !el.closest('summary')) continue;
      const style = getComputedStyle(el), b = el.getBoundingClientRect();
      if (!b.width || !b.height || b.bottom <= 0 || b.top >= innerHeight || style.visibility !== 'visible') continue;
      const icon = el instanceof SVGElement;
      const gradient = !icon && style.backgroundClip.includes('text') && style.backgroundImage !== 'none';
      let opacity = 1;
      for (let a = el; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        opacity *= Number(cs.opacity);
        for (const m of cs.filter.matchAll(/opacity\(([\d.]+)(%?)\)/g)) opacity *= +m[1] / (m[2] ? 100 : 1);
      }
      const rects = [];
      if (icon) rects.push(b);
      else for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        rects.push(...range.getClientRects());
      }
      const boxes = rects.filter(r => r.width > 2 && r.height > 3 && r.top >= -1 && r.bottom <= innerHeight+1)
        .map(r => [Math.max(0,Math.floor(r.left)),Math.max(0,Math.floor(r.top)),
          Math.min(innerWidth,Math.ceil(r.right)), Math.min(innerHeight,Math.ceil(r.bottom))]);
      if (!boxes.length) continue;
      const fill = icon ? style.stroke : style.webkitTextFillColor || style.color;
      mask.add(el);
      const large = parseFloat(style.fontSize) >= 24 || (+style.fontWeight >= 700 && parseFloat(style.fontSize) >= 18.67);
      targets.push({label, text:(el.textContent.trim() || el.parentElement.getAttribute('aria-label') || label).slice(0,45),
        boxes, fill, gradient, opacity, threshold: icon || large ? 3 : 4.5});
    }
  }
  const originals = [...mask].map(el => [el,el.getAttribute('style')]);
  window.__auditMask = () => {
    for (const [el] of originals) {
      if (el instanceof SVGElement) el.style.setProperty('stroke','transparent','important');
      else {
        if (getComputedStyle(el).backgroundClip.includes('text')) el.style.setProperty('background-image','none','important');
        el.style.setProperty('-webkit-text-fill-color','transparent','important');
        el.style.setProperty('text-shadow','none','important');
      }
    }
  };
  window.__auditRestore = () => {
    for (const [el, style] of originals) {
      if (style === null) el.removeAttribute('style');
      else el.setAttribute('style',style);
    }
    for (const undo of restore) undo();
    for (const a of paused) a.play();
    delete window.__auditMask;
    delete window.__auditRestore;
  };
  return {targets, width:innerWidth, height:innerHeight};
}

async function measure({targets, width, height, pictures}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const [ink, bg] = await Promise.all(pictures.map(async data => {
    const img = new Image();
    img.src = 'data:image/png;base64,'+data;
    await img.decode();
    if (img.width !== width || img.height !== height) throw Error('Capture dimensions changed');
    canvas.width = width; canvas.height = height;
    ctx.drawImage(img,0,0);
    return ctx.getImageData(0,0,width,height).data;
  }));
  const linear = Array.from({length:256},(_,n) => {
    const f=n/255;
    return f<=.04045 ? f/12.92 : ((f+.055)/1.055)**2.4;
  });
  const lum = (a,i=0) => .2126*linear[a[i]]+.7152*linear[a[i+1]]+.0722*linear[a[i+2]];
  const contrast = (a,b) => (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  return targets.map(({boxes, ...t}) => {
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle = t.fill;
    ctx.fillRect(0,0,1,1);
    const rgba = ctx.getImageData(0,0,1,1).data;
    const alpha = rgba[3]/255*t.opacity;
    let worst = Infinity, peak = 0, count = 0, measuredBands = 0;
    // Exclude anti-aliased edges. For solid fills composite the CSS ink at
    // effective opacity onto the measured background at each painted glyph.
    // For clipped gradients measure the strongest painted core per 1/6 line.
    for (const [x0,y0,x1,y1] of boxes) {
      const bands = Array.from({length:6},()=>0);
      for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) {
        const i=(y*width+x)*4;
        if (Math.max(...[0,1,2].map(j=>Math.abs(ink[i+j]-bg[i+j]))) < 7) continue;
        count++;
        const base=lum(bg,i), measured=contrast(lum(ink,i),base);
        peak=Math.max(peak,measured);
        if(t.gradient) {
          const band=Math.floor((x-x0)*6/(x1-x0));
          bands[band]=Math.max(bands[band],measured);
        } else {
          const composite=[0,1,2].map(k=>Math.round(alpha*rgba[k]+(1-alpha)*bg[i+k]));
          worst=Math.min(worst,contrast(lum(composite),base));
        }
      }
      if (t.gradient) for(const n of bands) if(n){ measuredBands++; worst=Math.min(worst,n); }
    }
    // A missing or nearly invisible painted foreground must not be rescued
    // by a nominally correct computed color.
    const ratio = !count || peak<1.5 ? (peak || 1) : worst;
    // A missing gradient or a few stray pixels in a whole sentence are not a pass.
    const review = t.gradient && (!measuredBands || !Number.isFinite(worst) || peak<1.5 ||
      (t.text.replace(/\s/g,'').length>=6 && measuredBands<3));
    return {...t, ratio:+ratio.toFixed(3), peak:+peak.toFixed(3),
      ...(review ? {review:'Unmeasurable gradient'} : {}), ok:!review&&Number.isFinite(ratio)&&ratio>=t.threshold};
  });
}
async function sample(page, reader, selectors, output, name) {
  const state=await page.evaluate(prepare,selectors);
  assert.ok(state.targets.length, name+' has no measurable text');
  const capture=()=>page.screenshot({scale:'css', caret:'initial',timeout:10000});
  let visible, blank;
  try {
    page.__capture=true;
    visible=await capture();
    await page.evaluate(()=>window.__auditMask());
    blank=await capture();
  } finally {
    page.__capture=false;
    await page.evaluate(()=>window.__auditRestore());
  }
  if(output) fs.writeFileSync(path.join(output,name+'.png'),visible);
  return reader.evaluate(measure,{...state,pictures:[visible,blank].map(x=>x.toString('base64'))});
}
module.exports={sample};
