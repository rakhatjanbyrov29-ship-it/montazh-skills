(function () {
  "use strict";
  var D = window.DECK;
  var EDIT_KEY = "jas-sarbaz-2026-edits-v2";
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
  function allEmpty(arr) { return arr.every(isEmpty); }
  // editable text node (empty → hidden on show, visible as "—" in edit mode)
  function T(tag, cls, path, val, extra) {
    var c = (cls || "") + (isEmpty(val) ? " empty" : "");
    return "<" + tag + ' class="' + c.trim() + '" data-k="' + path + '"' + (extra || "") + ">" + esc(isEmpty(val) ? "—" : val) + "</" + tag + ">";
  }
  function d(ms) { return ' style="--d:' + ms + 'ms"'; }
  function st(css, ms) { return ' style="' + css + (ms != null ? ";--d:" + ms + "ms" : "") + '"'; }
  function photo(cls, p, delay, zoom, label, lpath) {
    if (!p || !p.src) return "";
    return '<div class="ph a-ph ' + cls + '"' + d(delay) + '><img ' + (zoom ? 'class="zoom" ' : "") + 'src="' + esc(p.src) + '" style="object-position:' + esc(p.pos || "50% 50%") + '" alt="" draggable="false">' +
      (label != null ? T("div", "tag", lpath, label) : "") + "</div>";
  }
  function bg(s) { return s.bg ? '<div class="bg" style="background-image:url(assets/bg/' + esc(s.bg) + '.jpg)"></div><div class="shade"></div>' : ""; }
  function head(s, k, kickerPath) {
    return (kickerPath ? T("div", "kick a-fade", k + kickerPath, s[kickerPath], d(80)) : "") +
      T("h2", "h2 a-mask", k + "title", s.title, d(150)) + '<div class="rule a-line"' + d(450) + "></div>";
  }

  var ORN = '<svg viewBox="-200 -200 400 400" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round">' +
    '<g id="hq"><path d="M0 -18 C0 -70 40 -112 92 -100 C136 -90 146 -38 112 -20 C86 -6 62 -26 72 -46 C80 -62 100 -58 102 -44"/>' +
    '<path d="M0 -18 C0 -70 -40 -112 -92 -100 C-136 -90 -146 -38 -112 -20 C-86 -6 -62 -26 -72 -46 C-80 -62 -100 -58 -102 -44"/></g>' +
    '<use href="#hq" transform="rotate(90)"/><use href="#hq" transform="rotate(180)"/><use href="#hq" transform="rotate(270)"/>' +
    '<rect x="-26" y="-26" width="52" height="52" transform="rotate(45)"/><circle r="168"/><circle r="186" stroke-width="3"/></svg>';
  function orn(pos) { return '<div class="orn ' + pos + '">' + ORN + "</div>"; }

  var ICON = {
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    book: '<path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5V20"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0"/>',
    pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    hand: '<path d="M7 12.5V6.8a1.4 1.4 0 0 1 2.8 0V11"/><path d="M9.8 10.5V5.4a1.4 1.4 0 0 1 2.8 0v5.1"/><path d="M12.6 10.6V6.4a1.4 1.4 0 0 1 2.8 0V12"/><path d="M15.4 11.5V9a1.4 1.4 0 0 1 2.8 0v5c0 4-2.6 7-6.4 7-2.6 0-4.2-1.2-5.6-3.4L4 14.2a1.4 1.4 0 0 1 2.3-1.6L7 13.6"/>',
    unity: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><path d="M13 14.6c.9-.4 1.9-.6 3-.6 2.5 0 4.7 1.8 5.5 5"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
    med: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
    cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5V16c3.5 2.5 7.5 2.5 11 0v-4.5"/><path d="M21.5 9.5V15"/>',
    badge: '<path d="M12 2.8l2.3 2 3-.3.8 2.9 2.6 1.5-1.2 2.8 1.2 2.8-2.6 1.5-.8 2.9-3-.3-2.3 2-2.3-2-3 .3-.8-2.9-2.6-1.5 1.2-2.8-1.2-2.8 2.6-1.5.8-2.9 3 .3z"/><path d="M9.2 12l2 2 3.6-3.6"/>',
    rescue: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>',
    elder: '<circle cx="11" cy="4.8" r="2"/><path d="M11 7.5v6l-3 7.5"/><path d="M11 13.5l3 7.5"/><path d="M11 9.5l-3.5 2.5"/><path d="M11 9.5l4 2v-.2"/><path d="M17 11v10"/>',
    leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>',
    tree: '<path d="M12 21v-6"/><path d="M12 3l-6 8h3l-4 5h14l-4-5h3z"/>',
    heart: '<path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z"/>',
    mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M8.5 21h7"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21.5l5-2.8 5 2.8-1.6-8.1"/>'
  };
  function icon(n) { return '<svg class="ic" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">' + (ICON[n] || ICON.shield) + "</svg>"; }

  /* ---------- slide renderers ---------- */
  var R = {};
  R.title = function (s, k) {
    return bg(s) + orn("tl") +
      '<div class="ghost a-fade"' + d(200) + ">2026</div>" +
      '<div class="halo a-fade"' + d(300) + "></div>" +
      (s.portrait && s.portrait.src ? '<img class="portrait a-port" src="' + esc(s.portrait.src) + '" alt=""' + d(300) + ' draggable="false">' : "") +
      T("div", "brand a-mask", k + "title", s.title, d(500)) +
      T("div", "sub a-mask", k + "subtitle", s.subtitle, d(650)) +
      T("h1", "name a-mask", k + "name", s.name, d(850)) +
      '<div class="rule a-line"' + d(1150) + "></div>" +
      T("div", "role a-up", k + "role", s.role, d(1300)) +
      T("div", "place a-fade", k + "place", s.place, d(1450));
  };
  function goalCard(s, k, it, j, css, delay) {
    var kk = k + "items." + j + ".";
    return '<div class="glass gcard a-up"' + st(css, delay) + ">" +
      T("div", "gn num", kk + "num", it.num) + icon(it.icon) +
      T("h3", "", kk + "title", it.title) + T("p", "", kk + "text", it.text) + "</div>";
  }
  R.goals = function (s, k) {
    var h = bg(s) + orn("br") + T("div", "part a-fade", k + "part", s.part, d(80)) + head(s, k);
    s.items.slice(0, 4).forEach(function (it, j) {
      var x = 96 + (j % 2) * 880, y = 262 + Math.floor(j / 2) * 372;
      h += goalCard(s, k, it, j, "left:" + x + "px;top:" + y + "px;width:852px;height:350px", 600 + j * 150);
    });
    return h;
  };
  R.goals2 = function (s, k) {
    var h = bg(s) + orn("br") + T("div", "part a-fade", k + "part", s.part, d(80)) + head(s, k) + photo("p0", s.photo, 400, true);
    s.items.slice(0, 3).forEach(function (it, j) {
      h += goalCard(s, k, it, j, "left:876px;top:" + (262 + j * 248) + "px;width:948px;height:226px", 600 + j * 150);
    });
    return h;
  };
  R.numbers = function (s, k) {
    var h = bg(s) + orn("br") + '<div class="ghost a-fade"' + d(200) + ">2026</div>" + head(s, k);
    s.stats.forEach(function (x, j) {
      h += '<div class="glass stat a-up' + (j % 2 ? " alt" : "") + '"' + st("left:" + (96 + j * 440) + "px", 550 + j * 150) + ">" +
        T("div", "val num", k + "stats." + j + ".value", x.value, ' data-count="' + esc(x.value) + '"') +
        '<div class="ln"></div>' + T("div", "lab", k + "stats." + j + ".label", x.label) + "</div>";
    });
    return h;
  };
  R.overview = function (s, k) {
    var h = bg(s) + orn("tr") + head(s, k);
    s.photos.slice(0, 4).forEach(function (p, j) { h += photo("p" + j, p, 400 + j * 150, j === 0, p.label, k + "photos." + j + ".label"); });
    return h;
  };
  function descPanel(s, k, cls, delay) {
    var e = allEmpty([s.event, s.desc]);
    return '<div class="glass desc a-up ' + cls + (e ? " opt-empty" : "") + '"' + d(delay) + ">" +
      '<div class="f">' + T("b", "", k + "eventLabel", s.eventLabel) + T("span", "", k + "event", s.event) + "</div>" +
      '<div class="f">' + T("b", "", k + "descLabel", s.descLabel) + T("span", "", k + "desc", s.desc) + "</div></div>";
  }
  R.history = function (s, k) {
    var h = bg(s) + orn("br") + head(s, k);
    s.photos.slice(0, 3).forEach(function (p, j) { h += j ? photo("p" + j, p, 450 + j * 150, false) : photo("p0", p, 450, true, s.subtitle, k + "subtitle"); });
    return h + descPanel(s, k, "", 1000);
  };
  R.education = function (s, k) {
    var h = bg(s) + orn("tr") + head(s, k) + '<div class="row">';
    s.cards.slice(0, 4).forEach(function (c, j) {
      var kk = k + "cards." + j + ".";
      h += '<div class="card">' + photo("", c, 400 + j * 150, false) +
        '<div class="glass cap a-up"' + d(900 + j * 150) + ">" + T("div", "t", kk + "name", c.name) +
        '<div class="m' + (isEmpty(c.desc) ? " opt-empty" : "") + '">' + T("span", "", k + "labels.desc", s.labels.desc) + T("i", "", kk + "desc", c.desc) + "</div></div></div>";
    });
    return h + "</div>";
  };
  R.veterans = function (s, k) {
    return bg(s) + orn("tr") + head(s, k) + photo("p0", s.photo, 350, true) +
      '<div class="glass quote a-up"' + d(700) + '><span class="qm">“</span>' + T("p", "", k + "subtitle", s.subtitle) + "</div>" +
      photo("p1", s.photo2, 850, false) + descPanel(s, k, "", 1100);
  };
  R.cooperation = function (s, k) {
    var e = allEmpty(s.fields.map(function (f) { return f.value; }));
    var h = bg(s) + orn("tl") + head(s, k) + photo("p0", s.photo, 300, true) + photo("p2", s.photo3, 550, false) + photo("p1", s.photo2, 700, false) +
      '<div class="glass fields a-up' + (e ? " opt-empty" : "") + '"' + d(900) + ">";
    s.fields.forEach(function (f, j) {
      h += '<div class="f' + (isEmpty(f.value) ? " opt-empty" : "") + '">' + T("div", "l", k + "fields." + j + ".label", f.label) + T("div", "v", k + "fields." + j + ".value", f.value) + "</div>";
    });
    return h + "</div>";
  };
  R.collective = function (s, k) {
    var h = bg(s) + orn("br") + head(s, k);
    s.photos.slice(0, 4).forEach(function (p, j) { h += photo("p" + j, p, 400 + j * 150, j < 2); });
    return h;
  };
  R.directions = function (s, k) {
    var h = bg(s) + orn("tl") + head(s, k) + photo("p0", s.photo, 350, true);
    s.items.slice(0, 6).forEach(function (it, j) {
      var x = 836 + (j % 2) * 504, y = 262 + Math.floor(j / 2) * 248;
      h += '<div class="glass dir a-up"' + st("left:" + x + "px;top:" + y + "px", 550 + j * 150) + ">" + icon(it.icon) +
        T("p", "", k + "items." + j + ".text", it.text) + "</div>";
    });
    return h;
  };
  R.projects = function (s, k) {
    var h = bg(s) + orn("br") + T("h2", "big a-mask", k + "title", s.title, d(200)) + '<div class="rule a-line"' + d(600) + "></div>";
    s.list.forEach(function (p, j) {
      h += '<div class="glass prow a-up"' + st("top:" + (190 + j * 172) + "px", 500 + j * 150) + ">" +
        T("div", "pn num", k + "list." + j + ".num", p.num) + T("div", "pt", k + "list." + j + ".name", p.name) + "</div>";
    });
    h += '<div class="glass also a-up"' + d(1200) + ">" + T("div", "al", k + "alsoLabel", s.alsoLabel);
    s.also.forEach(function (a, j) { h += T("div", "ai", k + "also." + j, a); });
    return h + "</div>";
  };
  function blocks(s, k, css0, delay0) {
    var h = '<div class="blks">';
    s.blocks.forEach(function (b, j) {
      h += '<div class="glass blk b' + j + ' a-up"' + d(delay0 + j * 150) + ">" + T("div", "bl", k + "blocks." + j + ".label", b.label) + T("p", "", k + "blocks." + j + ".text", b.text) + "</div>";
    });
    return h + "</div>";
  }
  R.proj1 = function (s, k) {
    return bg(s) + orn("tr") + head(s, k, "kicker") + photo("p0", s.photo, 350, true) + blocks(s, k, "", 650);
  };
  R.proj2 = function (s, k) {
    var h = bg(s) + orn("tr") + head(s, k, "kicker") + photo("p0", s.photo, 350, true) + blocks(s, k, "", 650);
    s.icons.forEach(function (c, j) {
      h += '<div class="glass ichip a-up"' + st("left:" + (1104 + (j % 2) * 366) + "px;top:" + (724 + Math.floor(j / 2) * 134) + "px", 1100 + j * 120) + ">" +
        icon(c.icon) + T("span", "", k + "icons." + j + ".label", c.label) + "</div>";
    });
    return h;
  };
  R.proj3 = function (s, k) {
    var h = bg(s) + '<div class="ghost a-scale"' + d(200) + ">100</div>" + head(s, k, "kicker") +
      '<div class="glass goal a-up"' + d(600) + ">" + T("div", "bl", k + "goalLabel", s.goalLabel) + T("p", "", k + "goal", s.goal) + "</div>" +
      T("div", "dl a-fade", k + "dirLabel", s.dirLabel, d(750));
    s.dirs.forEach(function (x, j) {
      h += '<div class="glass dcard a-up"' + st("left:" + (96 + j * 441) + "px", 850 + j * 150) + ">" + icon(x.icon) + T("p", "", k + "dirs." + j + ".text", x.text) + "</div>";
    });
    return h + '<div class="glass res a-up"' + d(1500) + ">" + T("div", "bl", k + "resultLabel", s.resultLabel) + T("p", "", k + "result", s.result) + "</div>";
  };
  R.proj4 = function (s, k) {
    var bars = "";
    for (var j = 0; j < 38; j++) { var hgt = 18 + Math.round(70 * Math.abs(Math.sin(j * 0.9) * Math.cos(j * 0.37))); bars += '<i style="height:' + hgt + "px;--w:" + (j * 45) + 'ms"></i>'; }
    var h = bg(s) + head(s, k, "kicker") +
      '<div class="talks a-fade"' + d(300) + '><div class="mic">' + icon("mic") + '</div><div class="tw">TALKS</div><div class="wave">' + bars + "</div></div>" +
      '<div class="glass t-goal a-up"' + d(600) + ">" + T("div", "bl", k + "goalLabel", s.goalLabel) + T("p", "", k + "goal", s.goal) + "</div>" +
      '<div class="glass t-fmt a-up"' + d(750) + ">" + T("div", "bl", k + "formatLabel", s.formatLabel) + T("p", "", k + "format", s.format) + "</div>" +
      '<div class="glass t-res a-up"' + d(900) + ">" + T("div", "bl", k + "resultLabel", s.resultLabel) + T("p", "", k + "result", s.result) + "</div>" +
      '<div class="glass t-guests a-up"' + d(1050) + ">" + T("div", "bl", k + "guestsLabel", s.guestsLabel) + "<ul>";
    s.guests.forEach(function (g, j) { h += T("li", "", k + "guests." + j, g); });
    return h + "</ul></div>";
  };
  R.issues = function (s, k) {
    var h = bg(s) + orn("tr") + head(s, k);
    s.blocks.slice(0, 3).forEach(function (b, j) {
      var kk = k + "blocks." + j + ".";
      h += '<div class="glass iblk a-up"' + st("left:" + (96 + j * 588) + "px", 500 + j * 150) + ">" + T("div", "n num", kk + "num", b.num) +
        T("h3", "", kk + "title", b.title) + '<div class="ln"></div>' + T("p", "", kk + "text", b.text) + "</div>";
    });
    return h;
  };
  R.plans = function (s, k) {
    var n = s.stages.length, gap = 36, w = (1728 - gap * (n - 1)) / n;
    var h = bg(s) + '<div class="ghost a-scale"' + d(150) + ">2027</div>" + T("div", "part a-fade", k + "part", s.part, d(80)) + head(s, k) +
      '<div class="track a-line"' + d(600) + "></div>";
    s.stages.forEach(function (x, j) {
      var left = 96 + j * (w + gap), dl = 800 + j * 300;
      h += '<div class="node a-fade"' + st("left:" + (left + 30) + "px", dl) + "></div>" +
        '<div class="stem a-fade"' + st("left:" + (left + 48) + "px", dl + 80) + "></div>" +
        '<div class="glass stage a-up"' + st("left:" + left + "px;width:" + w + "px", dl + 120) + ">" +
        T("div", "s num", k + "stages." + j + ".step", x.step) + T("p", "", k + "stages." + j + ".text", x.text) + "</div>";
    });
    return h;
  };
  R.conclusion = function (s, k) {
    var h = '<div class="bgfull" style="background-image:url(' + esc(s.photo.src) + ");background-position:" + esc(s.photo.pos || "50% 50%") + '"></div><div class="shade"></div>' +
      T("h2", "h2 a-mask", k + "title", s.title, d(200)) + '<div class="rule a-line"' + d(500) + '></div><div class="glass cpanel a-up"' + d(650) + ">";
    s.paras.forEach(function (p, j) { h += T("p", j === 1 ? "hl" : "", k + "paras." + j, p); });
    return h + "</div>";
  };
  R.final = function (s, k) {
    var h = '<div class="bgfull" style="background-image:url(' + esc(s.photo.src) + ");background-position:" + esc(s.photo.pos || "50% 50%") + '"></div><div class="shade"></div>' +
      T("h1", "h1 a-mask", k + "title", s.title, d(500)) + '<div class="rule a-line"' + d(900) + "></div>" +
      T("div", "fname a-up", k + "name", s.name, d(1100)) + '<div class="lines a-up"' + d(1300) + ">";
    s.lines.forEach(function (l, j) { h += (j ? "<i></i>" : "") + T("span", "", k + "lines." + j, l); });
    return h + "</div>";
  };

  /* ---------- build ---------- */
  var stage = document.getElementById("stage");
  document.title = D.meta.title;
  var html = "";
  D.slides.forEach(function (s, i) {
    if (s.hidden && !qs.has("all")) return;
    var fn = R[s.type] || R.goals;
    html += '<section class="slide dark s-' + s.type + '" data-i="' + i + '">' + fn(s, "slides." + i + ".") + "</section>";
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
    stage.style.transform = "translate(-50%,-50%) scale(" + s + ")";
  }
  addEventListener("resize", fit); fit();

  /* ---------- count up ---------- */
  function countUp(el) {
    var raw = el.getAttribute("data-count") || "";
    var m = raw.replace(/\s/g, "").match(/^([^\d]*)(\d+(?:[.,]\d+)?)(.*)$/);
    if (!m) return;
    var pre = m[1], target = parseFloat(m[2].replace(",", ".")), suf = m[3], dec = (m[2].split(/[.,]/)[1] || "").length;
    var t0 = performance.now(), dur = 1200;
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
  addEventListener("hashchange", function () { var n = parseInt(location.hash.slice(1), 10); if (n) go(n - 1); });
  window.__deck = { go: go, count: N };
})();
