// Снимает слайды для PowerPoint и PDF: фон без текста + координаты текста (build/), полные кадры (build/full/).
// Запуск: node tools/export.cjs   (нужен playwright)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build');
fs.mkdirSync(path.join(OUT, 'bgimg'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'full'), { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + ROOT + '/index.html?static&s=1');
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: '#chrome,#counter,#progress{display:none!important}' });
  const n = await p.evaluate(() => window.__deck.count);
  const slides = [];
  for (let i = 0; i < n; i++) {
    await p.evaluate(i => window.__deck.go(i), i);
    await p.waitForTimeout(350);
    const f = String(i + 1).padStart(2, '0');
    await p.screenshot({ path: `${OUT}/full/slide-${f}.jpg`, type: 'jpeg', quality: 88 });
    const texts = await p.evaluate(() => {
      const sl = document.querySelector('.slide.active'), sb = document.getElementById('stage').getBoundingClientRect(), k = sb.width / 1920;
      return [...sl.querySelectorAll('[data-k]')].filter(e => {
        const cs = getComputedStyle(e), r = e.getBoundingClientRect();
        return r.width > 0 && cs.display !== 'none' && parseFloat(cs.webkitTextStrokeWidth || 0) === 0 && e.innerText.trim();
      }).map(e => {
        const cs = getComputedStyle(e), r = e.getBoundingClientRect(), fs = parseFloat(cs.fontSize);
        const lh = cs.lineHeight === 'normal' ? fs * 1.36 : parseFloat(cs.lineHeight);
        return { k: e.dataset.k, text: e.innerText.replace(/\s*\n\s*/g, ' ').trim(), x: (r.left - sb.left) / k, y: (r.top - sb.top) / k, w: r.width / k, h: r.height / k,
          size: fs, lh, weight: +cs.fontWeight, color: cs.color, ls: parseFloat(cs.letterSpacing) || 0, italic: cs.fontStyle === 'italic',
          font: /Manrope/.test(cs.fontFamily.split(',')[0]) ? 'Manrope' : 'Noto Sans', align: cs.textAlign };
      }).map((o, j, arr) => o);
    });
    await p.evaluate(() => {
      const sl = document.querySelector('.slide.active');
      sl.querySelectorAll('[data-k]').forEach(e => { const cs = getComputedStyle(e); if (e.getBoundingClientRect().width > 0 && cs.display !== 'none' && parseFloat(cs.webkitTextStrokeWidth || 0) === 0) e.classList.add('pptx-text'); });
    });
    await p.addStyleTag({ content: '.pptx-text{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}' });
    await p.screenshot({ path: `${OUT}/bgimg/slide-${f}.jpg`, type: 'jpeg', quality: 86 });
    await p.evaluate(() => { document.querySelectorAll('.pptx-text').forEach(e => e.classList.remove('pptx-text')); });
    slides.push({ texts });
  }
  const title = await p.evaluate(() => window.DECK.meta.title);
  fs.writeFileSync(path.join(OUT, 'slides.json'), JSON.stringify({ title, slides }, null, 1));
  console.log('slides', n, 'errors', errs.length ? errs : 'none');
  await b.close();
})();
