// «Сыр жастары» агрегатор жаңалықтарына арналған тақырыптық мұқабалар (16:9 SVG).
// Іске қосу: node scripts/news-covers.mjs  → public/img/news-covers/*.svg
// Түстер сайттың токендерінен (globals.css): paper, ink, syr, green, orange, facade.
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1600, H = 900;
const C = { paper: "#f3ece2", paper2: "#e9dfd0", ink: "#2b2119", syr: "#0a8fd6", deep: "#1b45c4", green: "#0b8a3e", greenDeep: "#0d5a37", orange: "#ef7d10", facade: "#d9b27c", facadeDeep: "#c79a5f", caramel: "#7a5130" };

// Сыр өзенінің толқындары — барлық мұқабаға ортақ белгі
const river = (color, y0) =>
  [0, 1, 2].map((i) => {
    const y = y0 + i * 46;
    return `<path d="M-40 ${y} C 260 ${y - 70}, 520 ${y + 70}, 800 ${y} S 1340 ${y - 70}, 1640 ${y}" fill="none" stroke="${color}" stroke-width="${14 - i * 4}" stroke-linecap="round" opacity="${0.5 - i * 0.14}"/>`;
  }).join("");

// Қошқар мүйіз ою-өрнегі (бұрышта, нәзік)
const oyu = (x, y, s, color) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" opacity="0.55">
    <path d="M0 80 C 0 20, 60 0, 90 30 C 115 55, 95 95, 65 85 C 45 78, 50 55, 68 58"/>
    <path d="M0 80 C 0 20, -60 0, -90 30 C -115 55, -95 95, -65 85 C -45 78, -50 55, -68 58"/>
    <path d="M0 80 L 0 150"/></g>`;

const frame = (bg1, bg2, art, accent) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-hidden="true">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
<radialGradient id="glow" cx="0.78" cy="0.24" r="0.5"><stop offset="0" stop-color="#fffaf3" stop-opacity="0.9"/><stop offset="1" stop-color="#fffaf3" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
${river(C.syr, 700)}
${oyu(150, 110, 0.9, C.facadeDeep)}
<circle cx="1440" cy="140" r="8" fill="${accent}" opacity="0.5"/><circle cx="1480" cy="140" r="8" fill="${accent}" opacity="0.35"/><circle cx="1520" cy="140" r="8" fill="${accent}" opacity="0.2"/>
${art}
</svg>
`;

const covers = {
  // Спорт: жүгіру жолы мен доп
  sport: frame("#f6e6d3", "#efd2b3", `
    <g fill="none" stroke="${C.orange}" stroke-linecap="round">
      <path d="M380 620 A 420 260 0 0 1 1220 620" stroke-width="22" opacity="0.9"/>
      <path d="M450 620 A 350 205 0 0 1 1150 620" stroke-width="22" opacity="0.6"/>
      <path d="M520 620 A 280 150 0 0 1 1080 620" stroke-width="22" opacity="0.35"/>
    </g>
    <g transform="translate(800 470)">
      <circle r="120" fill="#fffaf3" stroke="${C.ink}" stroke-width="14"/>
      <path d="M-120 0 C -40 -40, 40 -40, 120 0 M -120 0 C -40 40, 40 40, 120 0 M 0 -120 C -40 -40, -40 40, 0 120" fill="none" stroke="${C.ink}" stroke-width="10" opacity="0.8"/>
    </g>`, C.orange),
  // Білім: ашық кітап пен жұлдыздар
  education: frame("#ebe6e4", "#d9dcea", `
    <g transform="translate(800 520)" stroke-linejoin="round">
      <path d="M0 -200 C -120 -250, -280 -240, -380 -190 L -380 120 C -280 70, -120 60, 0 110 Z" fill="#fffaf3" stroke="${C.deep}" stroke-width="14"/>
      <path d="M0 -200 C 120 -250, 280 -240, 380 -190 L 380 120 C 280 70, 120 60, 0 110 Z" fill="#fffaf3" stroke="${C.deep}" stroke-width="14"/>
      <path d="M0 -200 L 0 110" stroke="${C.deep}" stroke-width="14"/>
      <g stroke="${C.deep}" stroke-width="10" stroke-linecap="round" opacity="0.45">
        <path d="M-310 -130 C -230 -160, -130 -160, -70 -135"/><path d="M-310 -70 C -230 -100, -130 -100, -70 -75"/><path d="M-310 -10 C -230 -40, -130 -40, -70 -15"/>
        <path d="M70 -135 C 130 -160, 230 -160, 310 -130"/><path d="M70 -75 C 130 -100, 230 -100, 310 -70"/>
      </g>
    </g>
    <g fill="${C.facadeDeep}"><path d="M560 210 l14 34 36 4 -27 24 8 36 -31 -19 -31 19 8 -36 -27 -24 36 -4z"/><path d="M1050 170 l10 24 26 3 -19 17 6 26 -23 -14 -23 14 6 -26 -19 -17 26 -3z" opacity="0.7"/></g>`, C.deep),
  // Еріктілер: жүрек және бір-біріне қол созған адамдар
  volunteer: frame("#e8ece1", "#d3e3d2", `
    <g transform="translate(800 470)">
      <path d="M0 140 C -230 10, -250 -150, -120 -190 C -55 -210, -15 -170, 0 -130 C 15 -170, 55 -210, 120 -190 C 250 -150, 230 10, 0 140 Z" fill="${C.green}" opacity="0.92"/>
      <path d="M-70 -110 C -40 -140, 0 -120, 0 -90" fill="none" stroke="#fffaf3" stroke-width="12" stroke-linecap="round" opacity="0.6"/>
    </g>
    <g fill="${C.greenDeep}">
      ${[[-330, 0], [-210, 40], [210, 40], [330, 0]].map(([dx, dy]) => `<g transform="translate(${800 + dx} ${580 + dy})"><circle cy="-70" r="34"/><path d="M-55 40 C -55 -20, 55 -20, 55 40 Z"/></g>`).join("")}
    </g>`, C.green),
  // Мәдениет: домбыра және ою
  culture: frame("#f4e9d4", "#ead5ad", `
    <g transform="translate(800 470) rotate(-18)">
      <rect x="-14" y="-330" width="28" height="330" rx="10" fill="${C.caramel}"/>
      <rect x="-26" y="-360" width="52" height="46" rx="12" fill="${C.ink}"/>
      <path d="M0 -20 C 120 -20, 170 90, 150 170 C 130 250, 60 290, 0 290 C -60 290, -130 250, -150 170 C -170 90, -120 -20, 0 -20 Z" fill="${C.facade}" stroke="${C.caramel}" stroke-width="14"/>
      <circle cy="120" r="34" fill="${C.caramel}" opacity="0.85"/>
      <path d="M-6 -300 L -6 240 M 6 -300 L 6 240" stroke="#fffaf3" stroke-width="4" opacity="0.9"/>
    </g>
    ${oyu(1250, 520, 1.3, C.caramel)}`, C.caramel),
  // Жастар саясаты: сөйлеу бұлттары мен мінбер
  policy: frame("#e6ebef", "#cfe0ec", `
    <g transform="translate(800 480)">
      <rect x="-180" y="20" width="360" height="190" rx="22" fill="${C.ink}" opacity="0.9"/>
      <rect x="-230" y="-10" width="460" height="44" rx="14" fill="${C.syr}"/>
      <circle cy="110" r="44" fill="${C.facade}"/>
      <path d="M-330 -250 h250 a40 40 0 0 1 40 40 v90 a40 40 0 0 1 -40 40 h-150 l-60 50 v-50 h-40 a40 40 0 0 1 -40 -40 v-90 a40 40 0 0 1 40 -40 z" fill="#fffaf3" stroke="${C.syr}" stroke-width="12"/>
      <path d="M120 -300 h230 a40 40 0 0 1 40 40 v80 a40 40 0 0 1 -40 40 h-30 v50 l-60 -50 h-140 a40 40 0 0 1 -40 -40 v-80 a40 40 0 0 1 40 -40 z" fill="${C.syr}" opacity="0.85"/>
      <g stroke="${C.syr}" stroke-width="10" stroke-linecap="round" opacity="0.6"><path d="M-300 -195 h200"/><path d="M-300 -155 h140"/></g>
      <g stroke="#fffaf3" stroke-width="10" stroke-linecap="round" opacity="0.85"><path d="M150 -245 h170"/><path d="M150 -205 h110"/></g>
    </g>`, C.syr),
  // Жалпы: күн мен Сыр толқыны
  general: frame("#f3ece2", "#e3d6c2", `
    <circle cx="800" cy="430" r="170" fill="${C.facade}" opacity="0.9"/>
    <circle cx="800" cy="430" r="240" fill="none" stroke="${C.facadeDeep}" stroke-width="10" stroke-dasharray="4 30" stroke-linecap="round" opacity="0.7"/>
    ${river(C.deep, 560)}`, C.facadeDeep),
};

const out = new URL("../public/img/news-covers/", import.meta.url);
mkdirSync(out, { recursive: true });
for (const [name, svg] of Object.entries(covers)) {
  const min = svg.replace(/\n\s*/g, "").replace(/\s{2,}/g, " ");
  writeFileSync(new URL(`${name}.svg`, out), min + "\n");
  console.log(name, min.length, "B");
}
