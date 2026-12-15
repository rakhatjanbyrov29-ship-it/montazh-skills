// Собирает редактируемый PowerPoint из data.js (через build/data.json и build/frames.json).
const path = require("path"), fs = require("fs");
const pptxgen = require("pptxgenjs");
const ROOT = path.join(__dirname, "..");
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "build/data.json"), "utf8"));
const FR = JSON.parse(fs.readFileSync(path.join(ROOT, "build/frames.json"), "utf8"));
const IMG = path.join(ROOT, "build/pptx-img");
const C = { navy: "081C30", deep: "123650", sky: "00A9DF", sand: "C5B79E", gold: "C9A66B", ivory: "F5F3EE", white: "FFFFFF", muted: "B8C7D3", mutedL: "4A5D6E" };
const F = "Noto Sans", FN = "Manrope";
const P = v => v / 144;              // px (1920 сетка) → дюймы
const T = v => Math.round(v * 0.5 * 10) / 10; // px → pt
const empty = v => v == null || String(v).trim() === "" || String(v).trim() === "—";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; pres.title = D.meta.title; pres.author = "М. Тұрақ";
pres.theme = { headFontFace: F, bodyFontFace: F };

function txt(sl, text, x, y, w, h, o = {}) {
  const dark = o.dark !== false;
  const isE = empty(text);
  sl.addText(isE ? "—" : String(text), {
    x: P(x), y: P(y), w: P(w), h: P(h), margin: 0, isTextBox: true, fontFace: o.font || F,
    fontSize: T(o.size || 30), bold: !!o.bold, italic: !!o.italic, color: o.color || (dark ? C.white : C.navy),
    transparency: isE ? 45 : (o.tr || 0), valign: o.valign || "top", align: o.align || "left",
    lineSpacingMultiple: o.lh || 1.25, charSpacing: o.cs || 0, fit: "none", objectName: o.name,
  });
}
function glass(sl, x, y, w, h, dark, r = 22, name) {
  sl.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x: P(x), y: P(y), w: P(w), h: P(h), rectRadius: P(r),
    fill: { color: C.white, transparency: dark ? 90 : 62 },
    line: { color: dark ? C.white : C.white, transparency: dark ? 80 : 35, width: 0.75 },
    shadow: { type: "outer", color: "030C16", opacity: 0.35, blur: 18, offset: 6, angle: 90 }, objectName: name,
  });
}
function rule(sl, x, y, w) { sl.addShape(pres.shapes.RECTANGLE, { x: P(x), y: P(y), w: P(w), h: P(2), fill: { color: C.gold }, line: { type: "none" } }); }
function frames(sl, i) { (FR[i] || []).forEach(f => sl.addImage({ path: f.file, x: P(f.x), y: P(f.y), w: P(f.w), h: P(f.h), altText: "Фото: " + f.key, objectName: "Фото " + f.key })); }
function title(sl, s, dark, y = 100, w = 1600) { txt(sl, s.title, 100, y, w, 80, { size: 56, bold: true, dark, name: "Тақырып" }); rule(sl, 100, y + 96, 360); }
function chip(sl, text, x, y, w) { // подпись на фото
  sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: P(x), y: P(y), w: P(w), h: P(46), rectRadius: P(14), fill: { color: C.navy, transparency: 45 }, line: { color: C.white, transparency: 80, width: 0.75 } });
  txt(sl, "●  " + text, x + 16, y + 9, w - 24, 30, { size: 22, bold: true });
}

D.slides.forEach((s, i) => {
  const sl = pres.addSlide(); const dark = s.theme !== "light";
  sl.background = { path: path.join(IMG, `bg-${String(i + 1).padStart(2, "0")}.jpg`) };
  sl.transition = undefined;
  const k = s.id;
  if (k === "title") {
    txt(sl, "2026", 1000, 520, 940, 560, { font: FN, size: 520, bold: true, tr: 93 });
    sl.addShape(pres.shapes.RECTANGLE, { x: P(1140), y: P(170), w: P(2), h: P(740), fill: { color: C.gold }, line: { type: "none" } });
    frames(sl, i);
    txt(sl, "РЕСПУБЛИКАЛЫҚ КЕҢЕС", 104, 236, 800, 34, { size: 22, bold: true, color: C.gold, cs: 6 });
    txt(sl, s.title, 100, 290, 1000, 100, { size: 80, bold: true, cs: 3, name: "Тақырып" });
    txt(sl, s.subtitle, 104, 408, 900, 46, { size: 34, bold: true, color: C.sky, cs: 7 });
    rule(sl, 104, 490, 520);
    txt(sl, s.role, 104, 530, 860, 120, { size: 26, color: C.muted, lh: 1.3 });
    txt(sl, s.name, 104, 690, 860, 70, { size: 52, bold: true, cs: 4 });
    txt(sl, s.place, 104, 945, 600, 36, { size: 24, color: C.sand, cs: 4 });
  }
  if (k === "goals") {
    title(sl, s, dark);
    s.items.forEach((it, j) => {
      const y = 250 + j * 182; glass(sl, 100, y, 840, 154, dark, 22, "Міндет " + (j + 1));
      txt(sl, "0" + (j + 1), 136, y, 60, 154, { size: 22, bold: true, color: C.gold, font: FN, valign: "middle", dark });
      txt(sl, it.text, 210, y, 700, 154, { size: 29, dark, valign: "middle", lh: 1.2 });
    });
    frames(sl, i);
  }
  if (k === "overview") {
    title(sl, s, dark, 96); frames(sl, i);
    const g = [[100, 980, 1000], [1130, 630, 690], [1130, 980, 330], [1490, 980, 330]];
    s.photos.slice(0, 4).forEach((p, j) => { if (p.label) chip(sl, p.label, g[j][0] + 18, g[j][1] - 64, Math.min(g[j][2] - 36, 22 * p.label.length * 0.68 + 90)); });
  }
  if (k === "numbers") {
    title(sl, s, dark, 150); glass(sl, 100, 360, 1720, 440, dark, 22, "Сандар");
    s.stats.forEach((st, j) => {
      const x = 100 + j * 430;
      if (j) sl.addShape(pres.shapes.RECTANGLE, { x: P(x), y: P(430), w: P(1), h: P(300), fill: { color: C.gold, transparency: 40 }, line: { type: "none" } });
      txt(sl, st.value, x + 44, 410, 380, 160, { size: 136, bold: true, font: FN, name: "Сан " + (j + 1) });
      txt(sl, st.label, x + 44, 610, 340, 120, { size: 26, color: C.muted });
    });
    if (s.stats.some(st => empty(st.value)) && s.note) txt(sl, "* " + s.note, 100, 850, 1400, 34, { size: 22, color: C.muted });
  }
  if (k === "quality") {
    title(sl, s, dark);
    const pos = [[100, 270], [690, 270], [100, 630], [690, 630]];
    s.blocks.forEach((b, j) => {
      const [x, y] = pos[j]; glass(sl, x, y, 560, 330, dark, 22, "Көрсеткіш " + (j + 1));
      txt(sl, "0" + (j + 1), x + 40, y + 38, 100, 30, { size: 22, bold: true, color: C.gold, font: FN });
      txt(sl, b.title, x + 40, y + 76, 480, 84, { size: 32, bold: true, dark, lh: 1.15 });
      sl.addShape(pres.shapes.RECTANGLE, { x: P(x + 40), y: P(y + 180), w: P(480), h: P(1), fill: { color: C.navy, transparency: 80 }, line: { type: "none" } });
      txt(sl, s.resultLabel, x + 40, y + 200, 480, 30, { size: 22, color: C.mutedL, dark });
      txt(sl, b.result, x + 40, y + 238, 480, 70, { size: 28, bold: true, dark });
    });
    frames(sl, i);
  }
  if (k === "history") {
    title(sl, s, dark, 96); txt(sl, s.subtitle, 100, 206, 1600, 40, { size: 28, italic: true, color: C.sand });
    frames(sl, i); glass(sl, 100, 900, 1720, 84, dark, 22, "Сипаттама");
    sl.addText([
      { text: s.eventLabel.toUpperCase() + "   ", options: { color: C.gold, bold: true, fontSize: 10, charSpacing: 1 } },
      { text: empty(s.event) ? "—" : s.event, options: { color: C.white, fontSize: 13 } },
      { text: "      " + s.dateLabel.toUpperCase() + "   ", options: { color: C.gold, bold: true, fontSize: 10, charSpacing: 1 } },
      { text: empty(s.date) ? "—" : s.date, options: { color: C.white, fontSize: 13 } },
    ], { x: P(134), y: P(900), w: P(1650), h: P(84), margin: 0, valign: "middle", fontFace: F, isTextBox: true });
  }
  if (k === "education") {
    title(sl, s, dark, 96); frames(sl, i);
    const n = s.cards.slice(0, 4).length, w = (1720 - 28 * (n - 1)) / n;
    s.cards.slice(0, 4).forEach((c, j) => {
      const x = 100 + j * (w + 28);
      sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: P(x + 14), y: P(820), w: P(w - 28), h: P(146), rectRadius: P(16), fill: { color: C.navy, transparency: 40 }, line: { color: C.white, transparency: 75, width: 0.75 } });
      txt(sl, c.name, x + 36, 838, w - 72, 34, { size: 24, bold: true });
      sl.addText([
        { text: s.labels.date + "  ", options: { color: C.gold, bold: true } }, { text: empty(c.date) ? "—" : c.date, options: { color: "D9E3EA", breakLine: true } },
        { text: s.labels.desc + "  ", options: { color: C.gold, bold: true } }, { text: empty(c.desc) ? "—" : c.desc, options: { color: "D9E3EA" } },
      ], { x: P(x + 36), y: P(880), w: P(w - 72), h: P(76), margin: 0, fontFace: F, fontSize: 11, valign: "top", isTextBox: true, lineSpacingMultiple: 1.2 });
    });
  }
  if (k === "cooperation") {
    frames(sl, i);
    txt(sl, s.title, 100, 100, 540, 150, { size: 56, bold: true, lh: 1.1, name: "Тақырып" }); rule(sl, 100, 250, 300);
    glass(sl, 100, 290, 520, 370, dark, 22, "Кездесу");
    s.fields.forEach((f, j) => {
      const y = 318 + j * 112;
      if (j) sl.addShape(pres.shapes.RECTANGLE, { x: P(134), y: P(y - 14), w: P(452), h: P(1), fill: { color: C.white, transparency: 85 }, line: { type: "none" } });
      txt(sl, f.label, 134, y, 452, 30, { size: 22, bold: true, color: C.gold });
      txt(sl, f.value, 134, y + 36, 452, 50, { size: 28, bold: true });
    });
  }
  if (k === "achievements") {
    title(sl, s, dark);
    s.items.slice(0, 3).forEach((it, j) => {
      const x = 100 + j * 587; glass(sl, x, 280, 546, 700, dark, 22, "Жетістік " + (j + 1));
      if (!it.photo) {
        sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: P(x + 26), y: P(306), w: P(494), h: P(360), rectRadius: P(16), fill: { color: C.navy, transparency: 75 }, line: { color: C.gold, transparency: 40, width: 1, dashType: "dash" } });
        txt(sl, "★", x + 26, 400, 494, 70, { size: 60, color: C.gold, align: "center" });
        txt(sl, s.slotText, x + 66, 490, 414, 70, { size: 22, color: C.sand, align: "center" });
      }
      txt(sl, "0" + (j + 1), x + 26, 696, 200, 28, { size: 20, bold: true, color: C.gold, font: FN, cs: 5 });
      txt(sl, it.title, x + 26, 730, 494, 90, { size: 34, bold: true, lh: 1.15 });
      txt(sl, it.desc, x + 26, 830, 494, 130, { size: 24, color: C.muted });
    });
    frames(sl, i);
  }
  if (k === "issues") {
    title(sl, s, dark);
    s.blocks.slice(0, 3).forEach((b, j) => {
      const x = 100 + j * 587; glass(sl, x, 300, 546, 600, dark, 22, "Мәселе " + (j + 1));
      txt(sl, b.num, x + 42, 336, 300, 120, { size: 110, font: FN, color: C.gold, dark });
      txt(sl, b.title, x + 42, 490, 470, 50, { size: 34, bold: true, dark });
      sl.addShape(pres.shapes.RECTANGLE, { x: P(x + 42), y: P(556), w: P(80), h: P(1), fill: { color: C.deep, transparency: 50 }, line: { type: "none" } });
      txt(sl, b.text, x + 42, 580, 470, 300, { size: 28, dark });
    });
  }
  if (k === "plans") {
    title(sl, s, dark);
    sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: P(100), y: P(300), w: P(380), h: P(48), rectRadius: P(24), fill: { color: C.navy, transparency: 100 }, line: { color: C.gold, transparency: 40, width: 0.75 } });
    txt(sl, s.chip, 100, 300, 380, 48, { size: 22, color: C.sand, align: "center", valign: "middle" });
    sl.addShape(pres.shapes.RECTANGLE, { x: P(190), y: P(470), w: P(1540), h: P(2), fill: { color: C.gold }, line: { type: "none" } });
    const n = Math.min(4, s.stages.length), step = 1720 / n;
    s.stages.slice(0, 4).forEach((st, j) => {
      const x = 100 + j * step + 10, w = step - 40;
      sl.addShape(pres.shapes.OVAL, { x: P(x + 24), y: P(452), w: P(38), h: P(38), fill: { color: C.navy }, line: { color: C.gold, width: 1.5 } });
      sl.addShape(pres.shapes.OVAL, { x: P(x + 34), y: P(462), w: P(18), h: P(18), fill: { color: C.gold }, line: { type: "none" } });
      glass(sl, x, 540, w, 330, dark, 22, "Кезең " + (j + 1));
      txt(sl, st.step, x + 32, 572, 200, 60, { size: 56, bold: true, font: FN, color: C.gold });
      txt(sl, st.text, x + 32, 652, w - 64, 200, { size: 28, lh: 1.2 });
    });
    if (s.note) txt(sl, "* " + s.note, 100, 920, 1500, 34, { size: 22, color: C.muted });
  }
  if (k === "final") {
    txt(sl, s.title, 100, 725, 1720, 100, { size: 80, bold: true, cs: 2, name: "Тақырып" });
    rule(sl, 104, 866, 420);
    txt(sl, s.lines.join("   •   "), 104, 892, 1600, 44, { size: 28, color: "E6EDF2" });
  }
  // номер слайда
  txt(sl, String(i + 1).padStart(2, "0") + " / " + String(D.slides.length).padStart(2, "0"), 1700, 1032, 190, 26, { size: 16, font: FN, color: dark ? C.muted : C.mutedL, align: "right", dark });
});

const out = path.join(ROOT, "dist", "jas-sarbaz-2026.pptx");
fs.mkdirSync(path.dirname(out), { recursive: true });
pres.writeFile({ fileName: out }).then(f => {
  // плавная смена слайдов (Fade) — добавляем в XML каждого слайда
  const JSZip = require(require.resolve("jszip", { paths: [path.dirname(require.resolve("pptxgenjs"))] }));
  return JSZip.loadAsync(fs.readFileSync(f)).then(z => {
    const names = Object.keys(z.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    return Promise.all(names.map(n => z.file(n).async("string").then(x => {
      x = x.replace(/<p:transition[\s\S]*?<\/p:transition>|<p:transition[^>]*\/>/g, "");
      x = x.replace("</p:clrMapOvr>", '</p:clrMapOvr><p:transition spd="med"><p:fade/></p:transition>');
      if (!x.includes("<p:transition")) x = x.replace("</p:cSld>", '</p:cSld><p:transition spd="med"><p:fade/></p:transition>');
      z.file(n, x);
    }))).then(() => z.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })).then(b => { fs.writeFileSync(f, b); try { require("child_process").execSync(`zip -dq "${f}" "*/"`); } catch (e) {} console.log("written", f, (b.length / 1e6).toFixed(1) + "MB"); });
  });
});
