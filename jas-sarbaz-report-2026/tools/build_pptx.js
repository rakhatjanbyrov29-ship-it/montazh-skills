// Собирает редактируемый PowerPoint: фон слайда — картинка (фото, стекло, графика), весь текст — редактируемые надписи.
// Сначала: node tools/export.cjs ; потом: node tools/build_pptx.js
const path = require('path'), fs = require('fs');
const pptxgen = require('pptxgenjs');
const ROOT = path.join(__dirname, '..'), B = path.join(ROOT, 'build');
const D = JSON.parse(fs.readFileSync(path.join(B, 'slides.json'), 'utf8'));
const P = v => v / 144, PT = v => Math.round(v * 0.5 * 10) / 10;
function hex(c) { const m = c.match(/\d+(\.\d+)?/g).map(Number); return { hex: m.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase(), a: m[3] == null ? 1 : m[3] }; }
const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE'; pres.title = D.title; pres.author = 'Мадияр Тұрақ';
pres.theme = { headFontFace: 'Noto Sans', bodyFontFace: 'Noto Sans' };
D.slides.forEach((s, i) => {
  const sl = pres.addSlide();
  sl.background = { path: path.join(B, 'bgimg', `slide-${String(i + 1).padStart(2, '0')}.jpg`) };
  s.texts.forEach(t => {
    const c = hex(t.color), single = t.h < t.lh * 1.5;
    const extra = single ? Math.max(24, t.w * 0.08) : 12;
    let x = t.x, w = t.w + extra;
    if (t.align === 'center') x -= extra / 2; else if (t.align === 'right' || t.align === 'end') x -= extra;
    sl.addText(t.text, {
      x: P(x), y: P(t.y), w: P(w), h: P(t.h + 6), margin: 0, isTextBox: true, fontFace: t.font,
      fontSize: PT(t.size), bold: t.weight >= 600, italic: t.italic, color: c.hex, transparency: Math.round((1 - c.a) * 100),
      lineSpacing: PT(t.lh), charSpacing: t.ls ? PT(t.ls) : 0, valign: 'top', align: t.align === 'center' ? 'center' : (t.align === 'right' || t.align === 'end') ? 'right' : 'left',
      fit: 'none', wrap: !single, objectName: t.k,
    });
  });
});
const out = path.join(ROOT, 'dist', 'jas-sarbaz-2026.pptx');
fs.mkdirSync(path.dirname(out), { recursive: true });
pres.writeFile({ fileName: out }).then(f => {
  const JSZip = require(require.resolve('jszip', { paths: [path.dirname(require.resolve('pptxgenjs'))] }));
  return JSZip.loadAsync(fs.readFileSync(f)).then(z => {
    const names = Object.keys(z.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    return Promise.all(names.map(n => z.file(n).async('string').then(x => {
      x = x.replace(/<p:transition[\s\S]*?<\/p:transition>|<p:transition[^>]*\/>/g, '');
      x = x.replace('</p:clrMapOvr>', '</p:clrMapOvr><p:transition spd="med"><p:fade/></p:transition>');
      if (!x.includes('<p:transition')) x = x.replace('</p:cSld>', '</p:cSld><p:transition spd="med"><p:fade/></p:transition>');
      z.file(n, x);
    }))).then(() => z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })).then(b => { fs.writeFileSync(f, b); try { require('child_process').execSync(`zip -dq "${f}" "*/"`); } catch (e) {} console.log('written', f, (b.length / 1e6).toFixed(1) + 'MB'); });
  });
});
