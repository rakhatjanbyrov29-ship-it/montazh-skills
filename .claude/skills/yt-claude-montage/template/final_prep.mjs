// Итоговая сборка: pieces.json для v3 (исправленные оставленные) и v4 (новые) + общий звук на весь ролик по ВСЕМ итоговым сценам.
// node final_prep.mjs
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const ROOT = path.resolve('.'), V3 = path.join(ROOT, 'эффекты_v3'), V4 = path.join(ROOT, 'эффекты_v4'), SR = 48000;
const KEPT = JSON.parse(fs.readFileSync('work/kept.json', 'utf8'));
const FIX3 = ['01_call', '04_auto', '16_result', '34_chain'];
const NEW4 = ['10_ignore', '13_wow', '19_proxima', '22_3days', '23_gram', '24_more', '25_lose', '27b_notonly', '28_found', '29_does', '31_edit', '32_hour', '35_leader',
  '36_link', '37_format', '38_money', '38b_expert', '38c_phone', '40_cosmic20', '42_ai', '43b_first', '44_why', '45_7years', '46_need', '47_meta', '49_end'];
const DUR = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'media/cut.mp4']).toString().trim();
const br = await puppeteer.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--allow-file-access-from-files'] });
const p = (await br.pages())[0]; await p.setViewport({ width: 1920, height: 1080 });
await p.goto('file://' + path.resolve('video.html'), { waitUntil: 'networkidle0' });
const { SFX, PIECES } = await p.evaluate(() => {
  const m = {}; document.querySelectorAll('.scene[data-piece]').forEach(s => { m[s.dataset.piece] = [+s.dataset.s, +s.dataset.e]; });
  return { SFX: window.SFX, PIECES: m };
}); await br.close();
const miss = NEW4.filter(n => !PIECES[n]); if (miss.length) { console.log('нет в video.html:', miss); process.exit(1); }
const OLDK = Object.keys(KEPT).filter(n => !PIECES[n]); // оставленные, которых уже нет в video.html — звук берём из старого микса v2
OLDK.forEach(n => delete KEPT[n] && 0); const OLDKEPT = JSON.parse(fs.readFileSync('work/kept.json', 'utf8'));
console.log('звук из старого микса для:', OLDK);
const file4 = n => path.join(V4, n === '22_3days' ? '22_3days_v2.mov' : n + '.mov');
fs.writeFileSync(path.join(V3, 'pieces.json'), JSON.stringify({ pieces: FIX3.map(n => ({ name: n, s: PIECES[n][0], e: PIECES[n][1], file: path.join(V3, n + '.mov') })) }, null, 1));
const V5 = path.join(ROOT, 'эффекты_v5'), NEW5 = ['13_wow', '16_result', '22_3days', '24_more', '29_does', '31_edit', '32_hour', '35_leader', '38b_expert', '38c_phone', '45_7years', '47_meta', '47b_ae', '49_end'];
if (fs.existsSync(V5)) fs.writeFileSync(path.join(V5, 'pieces.json'), JSON.stringify({ pieces: NEW5.map(n => ({ name: n, s: PIECES[n][0], e: PIECES[n][1], file: path.join(V5, n + '.mov') })) }, null, 1));
fs.writeFileSync(path.join(V4, 'pieces.json'), JSON.stringify({ pieces: NEW4.map(n => ({ name: n, s: PIECES[n][0], e: PIECES[n][1], file: file4(n) })) }, null, 1));
// звуки: только сцены, которые реально будут в ролике; у оставленных — сдвиг, если пользователь их подвинул
const scenes = [...Object.entries(KEPT).map(([n, k]) => [n, PIECES[n][0], PIECES[n][1], k.start - PIECES[n][0]]), ...NEW4.map(n => [n, PIECES[n][0], PIECES[n][1], 0])];
const sfx = []; for (const [t, name, vol] of SFX) { const sc = scenes.find(([, a, b]) => t >= a - 0.05 && t < b + 0.05); if (sc) sfx.push([t + sc[3], name, vol]); }
console.log('звуков:', sfx.length, 'из', SFX.length, '· сцен:', scenes.length);
const mix = new Float32Array(Math.ceil((DUR + 1) * SR)), cache = {};
let last = -9; sfx.sort((a, b) => a[0] - b[0]).filter(([t, name]) => { if (/^(typing|tick)/.test(name)) return true; if (t - last < 0.09) return false; last = t; return true; })
  .filter(([t, name]) => t < DUR && fs.existsSync(`a/sfx/${name}.wav`)).forEach(([t, name, vol]) => {
    const buf = cache[name] ??= new Float32Array(new Uint8Array(execFileSync('ffmpeg', ['-v', 'error', '-i', `a/sfx/${name}.wav`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e8 })).buffer);
    let pk = 0;
    if (/^(w_|trans|whoosh|swish)/.test(name)) { let m = 0; for (let j = 0; j < buf.length; j += 64) { const a = Math.abs(buf[j]); if (a > m) { m = a; pk = j; } } pk = Math.min(pk, Math.round(0.5 * SR)); }
    if (/^riser/.test(name)) pk = buf.length - Math.round(0.05 * SR);
    const o = Math.max(0, Math.round(t * SR) - pk);
    for (let j = 0; j < buf.length && o + j < mix.length; j++) mix[o + j] += buf[j] * vol;
  });
OLDK.forEach(n => { const k = OLDKEPT[n];
  const buf = new Float32Array(new Uint8Array(execFileSync('ffmpeg', ['-v', 'error', '-ss', String(k.start), '-t', String(k.dur), '-i', 'эффекты_v2/sfx_mix.wav', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e9 })).buffer);
  const o = Math.round(k.start * SR); for (let j = 0; j < buf.length && o + j < mix.length; j++) mix[o + j] += buf[j]; });
// где тишина дольше 6 с — сообщить
let gaps = [], qs = 0; for (let s = 0; s < DUR; s += 0.5) { let m = 0; for (let j = Math.round(s * SR); j < Math.round((s + 0.5) * SR); j += 32) m = Math.max(m, Math.abs(mix[j] || 0)); if (m > 0.005) { if (s - qs > 6) gaps.push([qs, s]); qs = s + 0.5; } }
console.log('паузы без звуков > 6 с:', gaps.map(([a, b]) => `${a.toFixed(0)}–${b.toFixed(0)}`).join(', ') || 'нет');
fs.writeFileSync('work/_sfx.f32', Buffer.from(mix.buffer));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', 'work/_sfx.f32', '-t', String(DUR), '-af', 'alimiter=limit=0.9', '-ac', '2', path.join(V5, 'sfx_full_v5.wav')]);
fs.rmSync('work/_sfx.f32'); console.log('звук:', path.join(V5, 'sfx_full_v5.wav'));
