// Вшивает видео (data-clip окна) внутрь готовых прозрачных кусков. node clips_into_pieces.mjs "<папка эффектов>"
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const OUT = process.argv[2];
const br = await puppeteer.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--allow-file-access-from-files'] });
const p = await br.newPage(); await p.setViewport({ width: 1920, height: 1080 });
await p.goto('file://' + path.resolve('video.html'), { waitUntil: 'networkidle0' });
const clips = await p.evaluate(() => window.measureClips()); await br.close();
const info = JSON.parse(fs.readFileSync(path.join(OUT, 'pieces.json'), 'utf8'));
for (const pc of info.pieces) {
  const cs = clips.filter(c => c.on >= pc.s && c.on < pc.e); if (!cs.length) continue;
  const src = pc.file, dst = src.replace(/\.mov$/, '_v.mov');
  const ins = ['-i', src]; const flt = []; let last = '0:v';
  let k = 0;
  cs.forEach(c => {
    const on = c.on - pc.s, off = c.off - pc.s, sh = c.shrink || 0, R = c.round || 0;
    // 1) shrink: окошко «сжимается» из полного кадра (кадр всегда 1920×1080 через pad — размер внутри графа не меняется)
    if (sh) {
      k++; ins.push('-ss', String(c.from), '-t', String(sh + 0.1), '-i', c.file);
      const E = `(st(0,clip((t-${on.toFixed(3)})/${sh},0,1))*0+ld(0)*ld(0)*(3-2*ld(0)))`;
      const px = `${c.x}*(1920-iw)/(1920-${c.w})`, py = `${c.y}*(1080-ih)/(1080-${c.h})`;
      flt.push(`[${k}:v]fps=30,format=yuva444p,setpts=PTS-STARTPTS+${on.toFixed(3)}/TB,scale=w='2*trunc((1920+(${c.w}-1920)*${E})/2)':h='2*trunc((1080+(${c.h}-1080)*${E})/2)':eval=frame,pad=w=1920:h=1080:x='${px}':y='${py}':color=black@0:eval=frame,setsar=1,format=yuva444p[c${k}]`);  // 8 бит: с 10-битным альфа-каналом overlay затемняет
      flt.push(`[${last}][c${k}]overlay=0:0:enable='between(t,${on.toFixed(3)},${(on + sh - 0.001).toFixed(3)})':eof_action=pass:format=auto[o${k}]`); last = `o${k}`;
    }
    // 2) окошко фиксированного размера (round: скруглённые углы)
    const on2 = on + sh;
    k++; ins.push('-ss', String(c.from + sh), '-t', String(off - on2 + 0.1), '-i', c.file);
    const rnd = R ? `,format=yuva444p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='255*lte(hypot(max(max(${R}-X,X-(W-1-${R})),0),max(max(${R}-Y,Y-(H-1-${R})),0)),${R})'` : '';
    flt.push(`[${k}:v]fps=30,setpts=PTS-STARTPTS+${on2.toFixed(3)}/TB,scale=${c.w}:${c.h},setsar=1${rnd},format=yuva444p10le[c${k}]`);
    flt.push(`[${last}][c${k}]overlay=${c.x}:${c.y}:enable='between(t,${on2.toFixed(3)},${off.toFixed(3)})':eof_action=pass:format=auto[o${k}]`); last = `o${k}`;
  });
  flt.push(`[${last}]format=yuva444p10le[v]`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...ins, '-filter_complex', flt.join(';'), '-map', '[v]', '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', dst]);
  pc.file = dst; console.log('видео вшито:', path.basename(dst));
}
fs.writeFileSync(path.join(OUT, 'pieces.json'), JSON.stringify(info, null, 1));
