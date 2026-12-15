// Собирает редактируемый PowerPoint: фон-фото, стеклянные панели, фото, иконки, линии и тексты — отдельными объектами,
// с анимацией появления по порядку как в HTML. Запуск после export_native.cjs:
// NODE_PATH=<pptxgenjs> node tools/build_pptx_native.js
const pptxgen = require('pptxgenjs'), JSZip = require('jszip');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), B = path.join(ROOT, 'build');
const data = JSON.parse(fs.readFileSync(path.join(B, 'native.json')));
const IN = px => px / 144, PT = px => px * 0.5;
const hex = c => [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const tr = c => Math.round((1 - (c.a == null ? 1 : c.a)) * 100);
const FONT = 'Segoe UI';

// 1) фото: обрезка под рамку
fs.mkdirSync(path.join(B, 'nimg'), { recursive: true });
const jobs = [];
data.slides.forEach((s, si) => s.items.forEach((it, ii) => {
  if (it.t !== 'photo') return;
  const [px, py] = (it.pos || '50% 50%').split(' ').map(v => parseFloat(v) / 100);
  it.out = path.join(B, 'nimg', `s${si + 1}-${ii}.jpg`);
  jobs.push({ src: path.join(ROOT, it.src), w: it.w, h: it.h, px, py: isNaN(py) ? 0.5 : py, out: it.out });
}));
fs.writeFileSync(path.join(B, 'crop-jobs.json'), JSON.stringify(jobs));
execFileSync('python3', [path.join(__dirname, 'crop_photos.py'), path.join(B, 'crop-jobs.json')], { stdio: 'inherit' });

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.title = data.title || 'Жас Сарбаз — 2026';
pres.author = 'Мадияр Тұрақ';
const anims = [], rounds = [];

data.slides.forEach((s, si) => {
  const sl = pres.addSlide();
  sl.background = { path: path.join(B, 'nbg', `slide-${String(si + 1).padStart(2, '0')}.jpg`) };
  const A = [], R = {}; let n = 0;
  const nm = base => `${base} ${++n}`;
  const anim = (name, it) => { if (it.anim) A.push({ name, d: it.anim.d || 0 }); };
  s.items.forEach(it => {
    const pos = { x: IN(it.x), y: IN(it.y), w: IN(it.w), h: IN(it.h) };
    if (it.t === 'photo') {
      const name = nm('Фото');
      sl.addImage({ path: it.out, ...pos, objectName: name, altText: 'Фото' });
      if (it.radius) R[name] = Math.round(it.radius / Math.min(it.w, it.h) * 100000);
      anim(name, it);
    } else if (it.t === 'img') {
      const name = nm('Портрет');
      sl.addImage({ path: path.join(ROOT, it.src), ...pos, objectName: name, altText: 'Портрет' });
      anim(name, it);
    } else if (it.t === 'icon') {
      const name = nm('Иконка');
      sl.addImage({ path: path.join(B, 'icons', it.file), ...pos, objectName: name, altText: 'Иконка' });
      anim(name, it);
    } else if (it.t === 'shape') {
      if (it.k === 'tw') return; // фон градиентного текста TALKS — текст ниже
      const name = nm(it.glass ? 'Стекло' : 'Фигура');
      const o = { ...pos, objectName: name };
      o.fill = it.fill && it.fill.a ? { color: hex(it.fill), transparency: tr(it.fill) } : { type: 'none' };
      o.line = it.line ? { color: hex(it.line), transparency: tr(it.line), width: Math.max(0.5, it.lineW * 0.75) } : { type: 'none' };
      let shp = pres.shapes.RECTANGLE;
      if (it.ellipse) shp = pres.shapes.OVAL;
      else if (it.radius > 0.5) { shp = pres.shapes.ROUNDED_RECTANGLE; o.rectRadius = IN(Math.min(it.radius, Math.min(it.w, it.h) / 2)); }
      if (it.glass) o.shadow = { type: 'outer', color: '030C16', opacity: 0.35, blur: 18, offset: 6, angle: 90 };
      sl.addShape(shp, o);
      anim(name, it);
    } else if (it.t === 'text') {
      if (!it.text) return;
      const name = nm('Текст');
      const single = it.h < it.lh * 1.5;
      const extra = single ? Math.max(24, it.w * 0.08) : 12;
      let x = it.x, w = it.w + extra;
      if (it.align === 'center') x -= extra / 2; else if (it.align === 'right' || it.align === 'end') x -= extra;
      const o = { x: IN(x), y: IN(it.y), w: IN(w), h: IN(it.h), objectName: name, fontFace: FONT, fontSize: PT(it.size),
        bold: it.weight >= 600, italic: it.italic, margin: 0, valign: 'top', fit: 'none', wrap: !single,
        align: it.align === 'center' ? 'center' : (it.align === 'right' || it.align === 'end') ? 'right' : 'left',
        lineSpacing: PT(it.lh), charSpacing: it.ls ? PT(it.ls) : undefined };
      let c = it.color;
      if (it.k === 'tw') c = { r: 0, g: 169, b: 223, a: 1 };
      if (it.ghost || (c && c.a === 0)) {
        const sc = it.strokeColor && it.strokeColor.a ? it.strokeColor : { r: 255, g: 255, b: 255, a: 0.12 };
        const gold = sc.r > 150 && sc.b < 140;
        o.color = hex(sc); o.transparency = it.ghost ? (gold ? 82 : 88) : 40;
      } else { o.color = hex(c); if (c.a < 1) o.transparency = tr(c); }
      sl.addText(it.text, o);
      anim(name, it);
    }
  });
  anims.push(A); rounds.push(R);
});

(async () => {
  const out = path.join(ROOT, 'dist', 'jas-sarbaz-2026.pptx');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const buf = await pres.write({ outputType: 'nodebuffer' });
  const zip = await JSZip.loadAsync(buf);
  for (let i = 0; i < anims.length; i++) {
    const f = `ppt/slides/slide${i + 1}.xml`;
    let x = await zip.file(f).async('string');
    const ids = {};
    x.replace(/<p:cNvPr id="(\d+)" name="([^"]+)"/g, (_, id, name) => { ids[name] = id; });
    // скруглённые углы у фото
    for (const [name, adj] of Object.entries(rounds[i])) {
      const at = x.indexOf(`name="${name}"`); if (at < 0) continue;
      const g = x.indexOf('<a:prstGeom prst="rect">', at);
      const end = x.indexOf('</a:prstGeom>', g);
      x = x.slice(0, g) + `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst>` + x.slice(end);
    }
    const trans = '<p:transition spd="med"><p:fade/></p:transition>';
    let ctn = 3;
    const eff = A => A.filter(a => ids[a.name]).sort((a, b) => a.d - b.d).map(a => {
      const id = ids[a.name], c1 = ctn++, c2 = ctn++, c3 = ctn++;
      return `<p:par><p:cTn id="${c1}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="${Math.round(a.d)}"/></p:stCondLst><p:childTnLst>` +
        `<p:set><p:cBhvr><p:cTn id="${c2}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>` +
        `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${c3}" dur="600"/><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`;
    }).join('');
    let timing = '';
    if (eff(anims[i])) {
      ctn = 3; const inner = eff(anims[i]);
      timing = `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>` +
        `<p:par><p:cTn id="${ctn++}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>` +
        `<p:par><p:cTn id="${ctn++}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>` + '@@' +
        `</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>` +
        `</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
      timing = timing.replace('@@', eff(anims[i]));
    }
    x = x.replace(/<p:transition[\s\S]*?<\/p:transition>|<p:transition[^>]*\/>/g, '');
    x = x.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + trans + timing);
    if (!x.includes(trans)) x = x.replace('</p:sld>', trans + timing + '</p:sld>');
    zip.file(f, x);
  }
  fs.writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log('ok', out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB', 'anims', anims.map(a => a.length).join(','));
})();
