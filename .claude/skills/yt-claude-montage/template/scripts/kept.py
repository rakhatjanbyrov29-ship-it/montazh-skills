# какие куски эффектов сейчас лежат в проекте и где (то, что пользователь оставил)
import json, os, re
P = os.path.expandvars(r"%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\\" + os.environ.get("PROJECT", "ютуб"))
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
mats = {m["id"]: m for m in d["materials"]["videos"]}
out = {}
for t in d["tracks"]:
    print(t.get("name"), t["type"], len(t["segments"]))
    if not t.get("name", "").startswith("Эффекты"): continue
    for s in t["segments"]:
        m = mats[s["material_id"]]; name = re.sub(r"(_v)?\.mov$", "", os.path.basename(m["path"]))
        out[name] = {"start": s["target_timerange"]["start"] / 1e6, "dur": s["target_timerange"]["duration"] / 1e6,
                     "src": s["source_timerange"]["start"] / 1e6, "path": m["path"], "track": t["name"]}
json.dump(out, open("work/kept.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for k, v in sorted(out.items(), key=lambda x: x[1]["start"]): print(k, round(v["start"], 3), round(v["dur"], 3), round(v["src"], 3), v["track"])
print("duration", d["duration"] / 1e6)
