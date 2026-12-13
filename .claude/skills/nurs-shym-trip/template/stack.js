// НУРС-SHYM-TRIP — плотные строки титров (правка Нұрсерік: «воздух между строками — минимум, это даёт компактность и минимализм»).
// Строка ставится вплотную к другой по РЕАЛЬНЫМ границам букв (не по line-height):
//   data-under="id" — сразу под элементом id;  data-over="id" — сразу над ним.
//   data-gap="10" — зазор между буквами строк в px (по умолчанию 12).
// Подключать после engine.js: <script src="stack.js"></script>
(() => {
  const GAP = 12;
  const ctx = document.createElement('canvas').getContext('2d');
  const ink = el => {
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
    const txt = (el.dataset.txt || el.textContent).trim();
    const t = cs.textTransform === 'uppercase' ? txt.toUpperCase() : txt;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
    // верх строки — без кратки «Й/й» и точек «Ё/ё»; низ — по базовой линии (хвосты Қ, Ң, Д, у, р уходят в зазор)
    const m = ctx.measureText(t.replace(/Й/g, 'И').replace(/й/g, 'и').replace(/Ё/g, 'Е').replace(/ё/g, 'е'));
    const L = cs.lineHeight === 'normal' ? m.fontBoundingBoxAscent + m.fontBoundingBoxDescent : parseFloat(cs.lineHeight);
    const base = (L - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent; // от верха блока до базовой линии
    return { base, asc: m.actualBoundingBoxAscent, desc: 0 };
  };
  const top = el => parseFloat(el.style.top) || 0;
  const place = (el, done) => {
    if (done.has(el)) return; done.add(el);
    const id = el.dataset.under || el.dataset.over, ref = document.getElementById(id);
    if (!ref) return;
    if (ref.dataset.under || ref.dataset.over) place(ref, done);
    const g = el.dataset.gap !== undefined ? parseFloat(el.dataset.gap) : GAP;
    const r = ink(ref), e = ink(el), rt = top(ref);
    if (el.dataset.under) { const inkBot = rt + r.base + r.desc; el.style.top = (inkBot + g - (e.base - e.asc)) + 'px'; }
    else { const inkTop = rt + r.base - r.asc; el.style.top = (inkTop - g - (e.base + e.desc)) + 'px'; }
  };
  window.READY = Promise.resolve(window.READY).then(r => {
    const done = new Set();
    document.querySelectorAll('[data-under],[data-over]').forEach(el => place(el, done));
    return r;
  });
})();
