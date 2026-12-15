(function () {
  "use strict";
  var D = window.DECK;
  var EDIT_KEY = "jas-sarbaz-2026-edits";
  var qs = new URLSearchParams(location.search);
  var STATIC = qs.has("static");

  /* ---------- saved edits (edit mode, this browser only) ---------- */
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(EDIT_KEY) || "{}"); } catch (e) { saved = {}; }
  function setPath(obj, path, val) {
    var p = path.split("."), o = obj;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = val;
  }
  Object.keys(saved).forEach(function (k) { try { setPath(D, k, saved[k]); } catch (e) {} });

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function isEmpty(v) { return v == null || String(v).trim() === "" || String(v).trim() === "—"; }
  // editable text node
  function T(tag, cls, path, val, extra) {
    var c = (cls || "") + (isEmpty(val) ? " empty" : "");
    return "<" + tag + ' class="' + c.trim() + '" data-k="' + path + '"' + (extra || "") + ">" + esc(isEmpty(val) ? "—" : val) + "</" + tag + ">";
  }
  function d(ms) { return ' style="--d:' + ms + 'ms"'; }
  function photo(cls, p, delay, zoom) {
    if (!p || !p.src) return "";
    return '<div class="ph a-ph ' + cls + '"' + d(delay) + '><img ' + (zoom ? 'class="zoom" ' : "") + 'src="' + esc(p.src) + '" style="object-position:' + esc(p.pos || "50% 50%") + '" alt="" draggable="false"></div>';
  }
  function bg(s) { return '<div class="bg" style="background-image:url(assets/bg/' + esc(s.bg) + '.jpg)"></div><div class="shade"></div>'; }

  var ORN = '<svg viewBox="-200 -200 400 400" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round">' +
    '<g id="hq"><path d="M0 -18 C0 -70 40 -112 92 -100 C136 -90 146 -38 112 -20 C86 -6 62 -26 72 -46 C80 -62 100 -58 102 -44"/>' +
    '<path d="M0 -18 C0 -70 -40 -112 -92 -100 C-136 -90 -146 -38 -112 -20 C-86 -6 -62 -26 -72 -46 C-80 -62 -100 -58 -102 -44"/></g>' +
    '<use href="#hq" transform="rotate(90)"/><use href="#hq" transform="rotate(180)"/><use href="#hq" transform="rotate(270)"/>' +
    '<rect x="-26" y="-26" width="52" height="52" transform="rotate(45)"/><circle r="168"/><circle r="186" stroke-width="3"/></svg>';
  function orn(pos) { return '<div class="orn ' + pos + '">' + ORN + "</div>"; }

  var ICON = {
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    book: '<path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5V20"/>',
    rise: '<path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/><path d="M14 8h4v4"/>',
    unity: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><path d="M13 14.6c.9-.4 1.9-.6 3-.6 2.5 0 4.7 1.8 5.5 5"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21.5l5-2.8 5 2.8-1.6-8.1"/><path d="M12 6.4l.8 1.7 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.7.9.4-1.8-1.3-1.2 1.8-.2z"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">' + (ICON[n] || ICON.shield) + "</svg>"; }

  /* ---------- slide renderers ---------- */
  var R = {};
  R.title = function (s, i) {
    var k = "slides." + i + ".";
    return bg(s) + orn("tl") +
      '<div class="ghost a-fade"' + d(200) + ">2026</div>" +
      '<div class="halo a-fade"' + d(400) + "></div>" +
      '<div class="vrule a-line"' + d(600) + "></div>" +
      photo("", s.portrait, 400, true) +
      '<div class="eyebrow a-fade"' + d(700) + ">Республикалық кеңес</div>" +
      T("div", "h1 a-mask", k + "title", s.title, d(700)) +
      T("div", "sub a-mask", k + "subtitle", s.subtitle, d(900)) +
      '<div class="rule a-line"' + d(1150) + "></div>" +
      T("div", "role a-up", k + "role", s.role, d(1300)) +
      T("div", "name a-up", k + "name", s.name, d(1450)) +
      T("div", "place a-fade", k + "place", s.place, d(1600));
  };
  R.goals = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("br") +
      T("div", "h2 a-mask", k + "title", s.title, d(150)) + '<div class="rule a-line"' + d(450) + "></div>";
    s.items.forEach(function (it, j) {
      h += '<div class="glass item a-up" style="top:' + (250 + j * 182) + 'px;--d:' + (500 + j * 160) + 'ms">' +
        '<span class="n">0' + (j + 1) + "</span>" + icon(it.icon) + T("p", "", k + "items." + j + ".text", it.text) + "</div>";
    });
    return h + photo("", s.photo, 300, true);
  };
  R.overview = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("tr") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>";
    s.photos.slice(0, 4).forEach(function (p, j) {
      h += '<div class="ph a-ph p' + j + '" style="--d:' + (350 + j * 150) + 'ms"><img src="' + esc(p.src) + '" style="object-position:' + esc(p.pos || "50% 50%") + '" alt="">' +
        (p.label != null ? T("div", "tag", k + "photos." + j + ".label", p.label) : "") + "</div>";
    });
    return h;
  };
  R.numbers = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("br") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>" +
      '<div class="glass panel a-up"' + d(450) + ">";
    s.stats.forEach(function (st, j) {
      h += '<div class="stat" style="left:' + j * 430 + 'px">' +
        T("div", "val num", k + "stats." + j + ".value", st.value, ' data-count="' + esc(st.value) + '"') +
        T("div", "lab", k + "stats." + j + ".label", st.label) + "</div>";
    });
    h += "</div>";
    var anyEmpty = s.stats.some(function (st) { return isEmpty(st.value); });
    if (anyEmpty && s.note) h += T("div", "note a-fade", k + "note", s.note, d(1100));
    return h;
  };
  R.quality = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("tl") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>";
    s.blocks.forEach(function (b, j) {
      h += '<div class="glass blk b' + j + ' a-up"' + d(450 + j * 150) + '><div class="n">0' + (j + 1) + "</div>" +
        T("h3", "", k + "blocks." + j + ".title", b.title) + '<div class="ln"></div>' +
        T("div", "rl", k + "resultLabel", s.resultLabel) + T("div", "rv", k + "blocks." + j + ".result", b.result) + "</div>";
    });
    (s.photos || []).slice(0, 2).forEach(function (p, j) { h += photo("p" + j, p, 350 + j * 150, j === 1); });
    return h;
  };
  R.history = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("br") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>" +
      T("div", "sub a-fade", k + "subtitle", s.subtitle, d(550));
    s.photos.slice(0, 3).forEach(function (p, j) { h += photo("p" + j, p, 400 + j * 150, true); });
    h += '<div class="glass desc a-up"' + d(950) + ">" + T("b", "", k + "eventLabel", s.eventLabel) + T("span", "", k + "event", s.event) +
      '<i class="sep"></i>' + T("b", "", k + "dateLabel", s.dateLabel) + T("span", "", k + "date", s.date) + "</div>";
    return h;
  };
  R.education = function (s, i) {
    var k = "slides." + i + ".", L = s.labels, h = bg(s) + orn("tr") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + '></div><div class="row">';
    s.cards.slice(0, 4).forEach(function (c, j) {
      var kk = k + "cards." + j + ".";
      h += '<div class="card">' + photo("", c, 350 + j * 150, false) +
        '<div class="glass cap a-up"' + d(800 + j * 150) + ">" +
        T("div", "t", kk + "name", c.name) +
        '<div class="m">' + T("span", "", k + "labels.date", L.date) + T("i", "", kk + "date", c.date) + "</div>" +
        '<div class="m">' + T("span", "", k + "labels.desc", L.desc) + T("i", "", kk + "desc", c.desc) + "</div>" +
        "</div></div>";
    });
    return h + "</div>";
  };
  R.cooperation = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("tl") + photo("p0", s.photo, 250, true) +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(450) + "></div>" +
      '<div class="glass fields a-up"' + d(550) + ">";
    s.fields.forEach(function (f, j) {
      h += '<div class="f">' + T("div", "l", k + "fields." + j + ".label", f.label) + T("div", "v", k + "fields." + j + ".value", f.value) + "</div>";
    });
    h += "</div>" + photo("p1", s.photo2, 800, false);
    return h;
  };
  R.achievements = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("br") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>";
    s.items.slice(0, 3).forEach(function (it, j) {
      var kk = k + "items." + j + ".";
      h += '<div class="glass card c' + j + ' a-up"' + d(450 + j * 170) + '><div class="slot">' +
        (it.photo ? '<img src="' + esc(it.photo) + '" alt="">' : icon("award") + T("span", "", k + "slotText", s.slotText)) +
        '</div><div class="k">0' + (j + 1) + "</div>" + T("h3", "", kk + "title", it.title) + T("div", "d", kk + "desc", it.desc) + "</div>";
    });
    return h;
  };
  R.issues = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("tr") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>";
    s.blocks.slice(0, 4).forEach(function (b, j) {
      var kk = k + "blocks." + j + ".";
      h += '<div class="glass blk c' + j + ' a-up"' + d(450 + j * 170) + ">" + T("div", "n num", kk + "num", b.num) +
        T("h3", "", kk + "title", b.title) + '<div class="ln"></div>' + T("div", "t", kk + "text", b.text) + "</div>";
    });
    return h;
  };
  R.plans = function (s, i) {
    var k = "slides." + i + ".", h = bg(s) + orn("br") +
      T("div", "h2 a-mask", k + "title", s.title, d(100)) + '<div class="rule a-line"' + d(400) + "></div>" +
      T("div", "chip a-fade", k + "chip", s.chip, d(500)) +
      '<div class="track a-line"' + d(650) + "></div>";
    var n = Math.min(s.stages.length, 4), step = 1720 / n;
    s.stages.slice(0, 4).forEach(function (st, j) {
      var x = 100 + j * step + 10, w = step - 40;
      h += '<div class="node a-fade" style="left:' + (x + 24) + 'px;--d:' + (850 + j * 260) + 'ms"></div>' +
        '<div class="glass stage a-up" style="left:' + x + "px;width:" + w + "px;--d:" + (950 + j * 260) + 'ms">' +
        T("div", "s num", k + "stages." + j + ".step", st.step) + T("p", "", k + "stages." + j + ".text", st.text) + "</div>";
    });
    if (s.note) h += T("div", "note a-fade", k + "note", s.note, d(2100));
    return h;
  };
  R.final = function (s, i) {
    var k = "slides." + i + ".";
    var h = '<div class="bgfull" style="background-image:url(' + esc(s.photo.src) + ");background-position:" + esc(s.photo.pos || "50% 50%") + '"></div><div class="shade"></div>' +
      T("div", "h1 a-mask", k + "title", s.title, d(500)) + '<div class="rule a-line"' + d(900) + '></div><div class="lines a-up"' + d(1100) + ">";
    s.lines.forEach(function (l, j) { h += (j ? "<i></i>" : "") + T("span", "", k + "lines." + j, l); });
    return h + "</div>";
  };
  var CLS = { title: "s-title", goals: "s-goals", overview: "s-over", numbers: "s-num", quality: "s-qual", history: "s-hist", education: "s-edu", cooperation: "s-coop", achievements: "s-ach", issues: "s-iss", plans: "s-plan", final: "s-final" };

  /* ---------- build ---------- */
  var stage = document.getElementById("stage");
  document.title = D.meta.title;
  var html = "";
  D.slides.forEach(function (s, i) {
    var fn = R[s.id] || R.goals;
    html += '<section class="slide ' + (s.theme || "dark") + " " + (CLS[s.id] || "") + '" data-i="' + i + '">' + fn(s, i) + "</section>";
  });
  stage.innerHTML = html;
  var slides = [].slice.call(stage.querySelectorAll(".slide"));
  var N = slides.length;

  /* chrome */
  var chrome = document.getElementById("chrome"), counter = document.getElementById("counter"), prog = document.getElementById("progress");
  var dots = "";
  for (var j = 0; j < N; j++) dots += '<button class="dot" data-go="' + j + '" title="' + (j + 1) + '"></button>';
  chrome.innerHTML = '<button class="ctl" data-act="prev">‹</button>' + dots + '<button class="ctl" data-act="next">›</button><button class="ctl" data-act="fs">⛶</button><button class="ctl" data-act="help">?</button>';

  /* ---------- scale ---------- */
  function fit() {
    var s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = "scale(" + s + ")";
  }
  addEventListener("resize", fit); fit();

  /* ---------- count up ---------- */
  function countUp(el) {
    var raw = el.getAttribute("data-count") || "";
    var m = raw.replace(/\s/g, "").match(/^([^\d]*)(\d+(?:[.,]\d+)?)(.*)$/);
    if (!m) return;
    var pre = m[1], target = parseFloat(m[2].replace(",", ".")), suf = m[3], dec = (m[2].split(/[.,]/)[1] || "").length;
    var t0 = performance.now(), dur = 1100;
    function fmt(v) { var s = v.toFixed(dec).replace(".", ","); return pre + s.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + suf; }
    if (STATIC) { el.textContent = fmt(target); return; }
    el.textContent = fmt(0);
    (function tick(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(target * e);
      if (p < 1 && el.closest(".slide").classList.contains("active")) requestAnimationFrame(tick); else el.textContent = fmt(target);
    })(t0);
  }

  /* ---------- navigation ---------- */
  var cur = -1;
  function go(n) {
    n = Math.max(0, Math.min(N - 1, n));
    if (n === cur) return;
    var prev = slides[cur];
    if (prev) { prev.classList.remove("active"); prev.classList.add("leaving"); setTimeout(function () { prev.classList.remove("leaving"); }, 720); }
    cur = n;
    var s = slides[n];
    void s.offsetWidth; // restart animations
    s.classList.add("active");
    if (!document.body.classList.contains("editing")) {
      [].forEach.call(s.querySelectorAll("[data-count]"), function (el) {
        if (!isEmpty(el.getAttribute("data-count"))) setTimeout(function () { countUp(el); }, STATIC ? 0 : 600);
      });
    }
    counter.innerHTML = "<b>" + String(n + 1).padStart(2, "0") + "</b> / " + String(N).padStart(2, "0");
    prog.style.width = ((n + 1) / N * 100) + "%";
    [].forEach.call(chrome.querySelectorAll(".dot"), function (b, k) { b.classList.toggle("on", k === n); });
    if (!STATIC) history.replaceState(null, "", "#" + (n + 1));
  }
  function next() { go(cur + 1); } function prev() { go(cur - 1); }
  function fs() {
    if (!document.fullscreenElement) (document.documentElement.requestFullscreen || function () {}).call(document.documentElement);
    else document.exitFullscreen();
  }

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("editing")) {
      if (e.key === "Escape") toggleEdit(false);
      return;
    }
    var k = e.key;
    if (k === "ArrowRight" || k === "ArrowDown" || k === " " || k === "PageDown" || k === "Enter") { e.preventDefault(); next(); }
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || k === "Backspace") { e.preventDefault(); prev(); }
    else if (k === "Home") go(0);
    else if (k === "End") go(N - 1);
    else if (k === "f" || k === "F" || k === "а" || k === "А") fs();
    else if (k === "e" || k === "E" || k === "у" || k === "У") toggleEdit(true);
    else if (k === "?" || k === "h" || k === "H" || k === "р" || k === "Р") document.body.classList.toggle("help");
    else if (k === "Escape") document.body.classList.remove("help");
    else if (/^[1-9]$/.test(k)) go(parseInt(k, 10) - 1);
    else if (k === "0") go(9);
  });
  chrome.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.go) go(+b.dataset.go);
    else if (b.dataset.act === "prev") prev();
    else if (b.dataset.act === "next") next();
    else if (b.dataset.act === "fs") fs();
    else if (b.dataset.act === "help") document.body.classList.toggle("help");
  });
  document.getElementById("viewport").addEventListener("click", function (e) {
    if (document.body.classList.contains("editing")) return;
    if (e.clientX < innerWidth * 0.25) prev(); else next();
  });
  document.getElementById("help").addEventListener("click", function () { document.body.classList.remove("help"); });
  var tx = null;
  addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
  addEventListener("touchend", function (e) {
    if (tx == null || document.body.classList.contains("editing")) return;
    var dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
  }, { passive: true });
  var hideT;
  addEventListener("mousemove", function () {
    document.body.classList.add("show-ui"); clearTimeout(hideT);
    hideT = setTimeout(function () { document.body.classList.remove("show-ui"); }, 2200);
  });

  /* ---------- edit mode ---------- */
  function toggleEdit(on) {
    document.body.classList.toggle("editing", on);
    [].forEach.call(stage.querySelectorAll("[data-k]"), function (el) {
      if (on) el.setAttribute("contenteditable", "true"); else el.removeAttribute("contenteditable");
    });
    if (on) {
      [].forEach.call(stage.querySelectorAll("[data-count]"), function (el) { el.textContent = isEmpty(el.getAttribute("data-count")) ? "—" : el.getAttribute("data-count"); });
    }
  }
  stage.addEventListener("input", function (e) {
    var el = e.target.closest("[data-k]"); if (!el) return;
    var v = el.innerText.replace(/\n+/g, " ").trim(), k = el.getAttribute("data-k");
    try { setPath(D, k, v); } catch (er) { return; }
    saved[k] = v; localStorage.setItem(EDIT_KEY, JSON.stringify(saved));
    el.classList.toggle("empty", isEmpty(v));
    if (el.hasAttribute("data-count")) el.setAttribute("data-count", v);
  });
  stage.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.closest("[data-k]")) { e.preventDefault(); e.target.blur(); } });
  document.getElementById("ed-save").onclick = function () {
    var txt = "/* «Жас Сарбаз» — презентация мәліметтері. Өзгерту режимінен сақталды. */\nwindow.DECK = " + JSON.stringify(D, null, 2) + ";\n";
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/javascript" }));
    a.download = "data.js"; a.click();
  };
  document.getElementById("ed-reset").onclick = function () {
    if (confirm("Барлық өзгерістерді тастап, data.js файлындағы мәтінге қайту керек пе?")) { localStorage.removeItem(EDIT_KEY); location.reload(); }
  };
  document.getElementById("ed-exit").onclick = function () { toggleEdit(false); };

  /* ---------- start ---------- */
  if (STATIC) document.body.classList.add("static");
  var start = parseInt(qs.get("s") || (location.hash || "#1").slice(1), 10) || 1;
  function begin() { go(start - 1); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(begin); else begin();
  window.__deck = { go: go, count: N };
})();
