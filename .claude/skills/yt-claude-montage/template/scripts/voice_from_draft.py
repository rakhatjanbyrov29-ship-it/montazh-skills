# work/voice_fast.wav — только звук по кускам главной дорожки (быстро, без видео)
import json, subprocess, sys
draft, outdir = sys.argv[1], sys.argv[2]
d = json.load(open(draft, encoding="utf-8"))
vids = {m["id"]: m for m in d["materials"]["videos"]}
segs = [(vids[s["material_id"]]["path"], s["source_timerange"]["start"] / 1e6, s["source_timerange"]["duration"] / 1e6) for s in d["tracks"][0]["segments"]]
f, cat = [], ""
for k, (_, a, dur) in enumerate(segs):
    f.append(f"[0:a]atrim={a:.4f}:{a+dur:.4f},asetpts=PTS-STARTPTS[a{k}]"); cat += f"[a{k}]"
f.append(f"{cat}concat=n={len(segs)}:v=0:a=1[a]")
open(f"{outdir}/work/_agraph.txt", "w", encoding="utf-8").write(";".join(f))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-vn", "-i", segs[0][0], "-/filter_complex", f"{outdir}/work/_agraph.txt", "-map", "[a]", "-ac", "1", "-ar", "16000", f"{outdir}/work/voice_fast.wav"], check=True)
print("ok")
