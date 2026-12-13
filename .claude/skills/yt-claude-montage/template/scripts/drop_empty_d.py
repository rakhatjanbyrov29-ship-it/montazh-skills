import json, os
P = os.path.expandvars(r"%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\\" + os.environ.get("PROJECT", "ютуб"))
out = open("work/o.txt", "w", encoding="utf-8")
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
d["tracks"] = [t for t in d["tracks"] if not (t.get("name") == "Эффекты D" and not t["segments"])]
for n, t in enumerate(d["tracks"]):
    for s in t["segments"]: s["track_render_index"] = n
mats = {m["id"]: m for m in d["materials"]["videos"]}
segs = [(s["target_timerange"]["start"] / 1e6, (s["target_timerange"]["start"] + s["target_timerange"]["duration"]) / 1e6, os.path.basename(mats[s["material_id"]]["path"]), t["name"])
        for t in d["tracks"] if t.get("name", "").startswith("Эффекты") for s in t["segments"]]
segs.sort()
for a, b in zip(segs, segs[1:]):
    if b[0] < a[1] - 0.01: print("наложение:", a, b, file=out)
print("сегментов:", len(segs), [(t.get("name") or t["type"], len(t["segments"])) for t in d["tracks"]], file=out)
blob = json.dumps(d, ensure_ascii=False)
for root, _, files in os.walk(P):
    for f in files:
        if f in ("draft_content.json", "template-2.tmp", "template.tmp"):
            q = os.path.join(root, f)
            try: same = json.load(open(q, encoding="utf-8")).get("id") == d["id"]
            except Exception: same = False
            if same: open(q, "w", encoding="utf-8").write(blob)
