# Собирает подложку media/cut.mp4 (1920x1080, 30 fps) и work/voice.wav ровно по кускам главной дорожки CapCut, с теми же LUT.
import json, subprocess, sys, os
draft, outdir = sys.argv[1], sys.argv[2]
d = json.load(open(draft, encoding="utf-8"))
vids = {m["id"]: m for m in d["materials"]["videos"]}
luts = [e["path"].split(";")[0] for e in d["materials"]["effects"] if e.get("type") == "lut"]
main = d["tracks"][0]
segs = []
for s in main["segments"]:
    st, tt = s["source_timerange"], s["target_timerange"]
    segs.append((vids[s["material_id"]]["path"], st["start"] / 1e6, st["duration"] / 1e6, tt["start"] / 1e6))
src = segs[0][0]
assert all(x[0] == src for x in segs)
os.makedirs(f"{outdir}/media", exist_ok=True); os.makedirs(f"{outdir}/work", exist_ok=True)
def esc(p): return p.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
lutf = ",".join(f"lut3d=file='{esc(l)}'" for l in luts)
f, cat = [], ""
for k, (_, a, dur, _) in enumerate(segs):
    f.append(f"[0:v]trim={a:.4f}:{a+dur:.4f},setpts=PTS-STARTPTS,fps=30,scale=1920:1080,setsar=1[v{k}]")
    f.append(f"[0:a]atrim={a:.4f}:{a+dur:.4f},asetpts=PTS-STARTPTS[a{k}]")
    cat += f"[v{k}][a{k}]"
f.append(f"{cat}concat=n={len(segs)}:v=1:a=1[vc][a]")
f.append(f"[vc]{lutf}[v]")
open(f"{outdir}/work/_graph.txt", "w", encoding="utf-8").write(";\n".join(f))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-/filter_complex", f"{outdir}/work/_graph.txt", "-map", "[v]", "-map", "[a]",
                "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                f"{outdir}/media/cut.mp4"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{outdir}/media/cut.mp4", "-vn", "-ac", "1", "-ar", "16000", f"{outdir}/work/voice.wav"], check=True)
print("ok", len(segs), "segments", sum(x[2] for x in segs), "s")
