// Разбирает HTML-слайды на объекты для «родного» PowerPoint: фон, стекло, фото, иконки, линии, тексты, задержки анимации.
// Запуск: node tools/export_native.cjs  → build/native.json, build/nbg/*.jpg, build/icons/*.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build');
for (const d of ['nbg', 'icons']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + ROOT + '/index.html?static&s=1');
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: '#chrome,#counter,#progress{display:none!important}' });
  const n = await p.evaluate(() => window.__deck.count);
  const slides = [], icons = {};
  for (let i = 0; i < n; i++) {
    await p.evaluate(i => window.__deck.go(i), i);
    await p.waitForTimeout(250);
    const items = await p.evaluate(() => {
      const sl = document.querySelector('.slide.active'), sb = document.getElementById('stage').getBoundingClientRect();
      const R = e => { const r = e.getBoundingClientRect(); return { x: r.left - sb.left, y: r.top - sb.top, w: r.width, h: r.height }; };
      const col = c => { const m = (c || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; };
      const gcol = img => { const m = (img || '').match(/rgba?\([^)]+\)/); return m ? col(m[0]) : null; };
      const delayOf = e => { const a = e.closest('.a-up,.a-fade,.a-mask,.a-ph,.a-line,.a-scale,.a-port'); if (!a) return null; return { d: parseFloat(getComputedStyle(a).getPropertyValue('--d')) || 0, kind: [...a.classList].find(c => c.startsWith('a-')) }; };
      const vis = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
      const skip = e => e.closest('.bg,.shade,.bgfull,.orn,.halo');
      const out = [];
      const textItem = (e, extra) => {
        const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize), lh = cs.lineHeight === 'normal' ? fs * 1.36 : parseFloat(cs.lineHeight);
        out.push(Object.assign({ t: 'text', k: e.dataset.k || e.className, text: e.innerText.replace(/\s*\n\s*/g, ' ').trim(), ...R(e), size: fs, lh, weight: +cs.fontWeight,
          color: col(cs.color), ls: parseFloat(cs.letterSpacing) || 0, italic: cs.fontStyle === 'italic', align: cs.textAlign,
          stroke: parseFloat(cs.webkitTextStrokeWidth) || 0, strokeColor: col(cs.webkitTextStrokeColor), anim: delayOf(e) }, extra || {}));
      };
      const pseudo = (e, which) => {
        const ps = getComputedStyle(e, which); if (!ps || ps.content === 'none' || ps.content === '') return;
        const fill = col(ps.backgroundColor), bw = parseFloat(ps.borderTopWidth) || 0, bc = col(ps.borderTopColor);
        if ((!fill || !fill.a) && !(bw && bc && bc.a)) return;
        const r = R(e), cs = getComputedStyle(e), w = parseFloat(ps.width), h = parseFloat(ps.height);
        let x, y;
        if (ps.position === 'absolute') { x = r.x + (parseFloat(ps.left) || 0) + (parseFloat(cs.borderLeftWidth) || 0); y = r.y + (parseFloat(ps.top) || 0) + (parseFloat(cs.borderTopWidth) || 0); if (ps.left === 'auto') x = r.x; }
        else { x = r.x + parseFloat(cs.paddingLeft); y = r.y + (r.h - h) / 2; }
        if (ps.inset && /^\d/.test(ps.inset) && ps.width === 'auto') { const ins = parseFloat(ps.inset); x = r.x + ins; y = r.y + ins; }
        const W = isNaN(w) ? r.w - 2 * (parseFloat(ps.inset) || 0) : w, H = isNaN(h) ? r.h - 2 * (parseFloat(ps.inset) || 0) : h;
        out.push({ t: 'shape', k: 'dot', x, y, w: W, h: H, fill, line: bw ? bc : null, lineW: bw, ellipse: ps.borderTopLeftRadius === '50%' || parseFloat(ps.borderTopLeftRadius) >= Math.min(W, H) / 2, radius: 0, anim: delayOf(e) });
      };
      sl.querySelectorAll('*').forEach(e => {
        if (skip(e) || !vis(e) || e.closest('svg') && e.tagName.toLowerCase() !== 'svg') return;
        if (e.closest('.ph') && !e.matches('.ph') && !e.closest('.tag')) return;
        const cs = getComputedStyle(e);
        if (e.matches('img.portrait')) { out.push({ t: 'img', k: 'portrait', src: e.getAttribute('src'), ...R(e), anim: delayOf(e) }); return; }
        if (e.matches('.ph')) { const im = e.querySelector('img'); out.push({ t: 'photo', k: 'photo', src: im.getAttribute('src'), pos: getComputedStyle(im).objectPosition, ...R(e), radius: parseFloat(cs.borderTopLeftRadius) || 0, anim: delayOf(e) }); return; }
        if (e.matches('svg.ic')) { out.push({ t: 'icon', k: 'icon', svg: e.outerHTML, color: cs.stroke, ...R(e), anim: delayOf(e) }); return; }
        if (e.tagName.toLowerCase() === 'svg') return;
        if (!e.matches('.slide')) {
          const fill = col(cs.backgroundColor), gfill = gcol(cs.backgroundImage), bw = parseFloat(cs.borderTopWidth) || 0, bc = col(cs.borderTopColor);
          const f = fill && fill.a ? fill : gfill;
          const blw = parseFloat(cs.borderLeftWidth) || 0;
          if ((f && f.a) || (bw && bc && bc.a)) {
            const r = R(e), rad = cs.borderTopLeftRadius;
            out.push({ t: 'shape', k: e.className || e.tagName, ...r, fill: f, line: bw && bc && bc.a ? bc : null, lineW: bw, ellipse: rad === '50%' || parseFloat(rad) >= Math.min(r.w, r.h) / 2 - 0.5 && Math.abs(r.w - r.h) < 2,
              radius: parseFloat(rad) || 0, glass: e.matches('.glass'), anim: delayOf(e) });
          } else if (blw && !bw) {
            const r = R(e); out.push({ t: 'shape', k: 'bar', x: r.x, y: r.y, w: blw, h: r.h, fill: col(cs.borderLeftColor), radius: 0, anim: delayOf(e) });
          }
        }
        if (e.matches('li,.ai,.tag,.node')) { pseudo(e, '::before'); pseudo(e, '::after'); }
        if ((e.matches('[data-k]') && e.innerText.trim()) || e.matches('.qm,.tw,.ghost')) textItem(e, e.matches('.ghost') ? { ghost: true } : null);
      });
      return out;
    });
    items.filter(it => it.t === 'icon').forEach(it => { const key = it.svg.replace(/class="[^"]*"/, '') + it.color; if (!icons[key]) icons[key] = { file: 'icon-' + Object.keys(icons).length + '.png', svg: it.svg, color: it.color }; it.file = icons[key].file; });
    const f = String(i + 1).padStart(2, '0');
    await p.addStyleTag({ content: `.slide:not(.active){display:none!important}.slide.active *{visibility:hidden!important}.slide.active :is(.bg,.shade,.bgfull,.orn,.orn *,.halo){visibility:visible!important}` });
    await p.screenshot({ path: `${OUT}/nbg/slide-${f}.jpg`, type: 'jpeg', quality: 88 });
    await p.evaluate(() => document.querySelectorAll('style').forEach(s => { if (s.textContent.includes('.slide.active *{visibility:hidden')) s.remove(); }));
    slides.push({ items });
  }
  // иконки в PNG с прозрачным фоном
  const q = await b.newPage({ viewport: { width: 400, height: 400 } });
  for (const ic of Object.values(icons)) {
    const svg = ic.svg.replace('<svg', `<svg width="240" height="240" style="stroke:${ic.color};fill:none;stroke-width:1.5;display:block"`);
    await q.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await (await q.$('svg')).screenshot({ path: `${OUT}/icons/${ic.file}`, omitBackground: true });
  }
  const title = await p.evaluate(() => window.DECK.meta.title);
  fs.writeFileSync(path.join(OUT, 'native.json'), JSON.stringify({ title, slides }, null, 1));
  console.log('slides', n, 'icons', Object.keys(icons).length, 'errors', errs.length ? errs : 'none');
  await b.close();
})();
