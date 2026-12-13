# python scripts/sheet.py out.jpg 3.8 6 9 ...  -> сетка 3 в ряд с подписью времени
import sys, subprocess
out, ts = sys.argv[1], sys.argv[2:]
ins, f = [], []
for i, t in enumerate(ts):
    ins += ["-i", f"work/still_{t}.jpg"]
    f.append(f"[{i}:v]scale=640:-1[s{i}]")
cols = 3
lay = "|".join(f"{(i % cols) * 640}_{(i // cols) * 360}" for i in range(len(ts)))
f.append("".join(f"[s{i}]" for i in range(len(ts))) + f"xstack=inputs={len(ts)}:layout={lay}:fill=black")
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", ";".join(f), out], check=True)
