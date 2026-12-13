import os
# Правки v5: в проекте меняются только файлы (и тайминги у наших сцен на «Эффекты C») + звук. Ничего не удаляется.
import json, sys, os, shutil, subprocess, time, re, uuid
sys.stdout.reconfigure(encoding="utf-8")
P = os.path.expandvars(r"%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\\" + os.environ.get("PROJECT", "ютуб"))
R = os.getcwd(); V5 = os.path.join(R, os.environ.get("FX", "эффекты_v5"))
if os.path.exists(os.path.join(P, ".locked")): sys.exit("Проект открыт в CapCut — закрой CapCut.")
fwd = lambda p: p.replace("\\", "/"); US = lambda s: int(round(s * 1e6))
def dur_us(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, check=True)
    return int(float(r.stdout.strip()) * 1e6)
bk = os.path.join(R, "бэкапы", "бэкап_ютуб_" + time.strftime("%Y%m%d_%H%M%S"))
shutil.copytree(P, bk, ignore=shutil.ignore_patterns(".locked"))
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
M, T = d["materials"], d["tracks"]
byid = {m["id"]: (k, m) for k, v in M.items() if isinstance(v, list) for m in v if isinstance(m, dict) and "id" in m}
pcs = {p["name"]: p for p in json.load(open(os.path.join(V5, "pieces.json"), encoding="utf-8"))["pieces"]}
done = set()
for t in T:
    if not t.get("name", "").startswith("Эффекты"): continue
    for s in t["segments"]:
        _, m = byid[s["material_id"]]; base = re.sub(r"(_v2)?(_v)?\.mov$", "", os.path.basename(m["path"]))
        if base not in pcs: continue
        pc = pcs[base]; nd = dur_us(pc["file"])
        m.update(path=fwd(pc["file"]), material_name=os.path.basename(pc["file"]), duration=nd)
        if "unique_id" in m: m["unique_id"] = uuid.uuid4().hex
        if t["name"] == "Эффекты C":   # наши новые сцены — тайминг из сцены
            s["target_timerange"] = {"start": US(pc["s"]), "duration": nd}; s["source_timerange"] = {"start": 0, "duration": nd}
        else:                           # оставленные пользователем — позицию не трогаем
            du = min(nd - s["source_timerange"]["start"], s["source_timerange"]["duration"])
            s["source_timerange"]["duration"] = s["target_timerange"]["duration"] = du
        done.add(base); print("обновлено:", base, t["name"], pc["s"])
print("не найдено в проекте:", sorted(set(pcs) - done))
sfx = os.path.join(V5, "sfx_full_v5.wav")
at = next(t for t in T if t.get("name") == "Звуки эффектов"); seg = at["segments"][0]; _, am = byid[seg["material_id"]]
main = next(t for t in T if t["type"] == "video")
vend = max(s["target_timerange"]["start"] + s["target_timerange"]["duration"] for s in main["segments"])
sd = min(dur_us(sfx), vend)
am.update(path=fwd(sfx), name=os.path.basename(sfx), duration=dur_us(sfx), type="extract_music", category_name="local", app_id=0)
for k in ("effect_id", "request_id", "category_id", "music_id", "third_resource_id"):
    if k in am: am[k] = ""
if "unique_id" in am: am["unique_id"] = uuid.uuid4().hex
seg.update(source_timerange={"start": 0, "duration": sd}, target_timerange={"start": 0, "duration": sd}, volume=1.0)
segs = sorted((s["target_timerange"]["start"] / 1e6, (s["target_timerange"]["start"] + s["target_timerange"]["duration"]) / 1e6, t["name"]) for t in T if t.get("name", "").startswith("Эффекты") for s in t["segments"])
for a, b in zip(segs, segs[1:]):
    if b[0] < a[1] - 0.01: print("наложение:", a, b)
blob = json.dumps(d, ensure_ascii=False)
for root, _, files in os.walk(P):
    for f in files:
        if f in ("draft_content.json", "template-2.tmp", "template.tmp"):
            q = os.path.join(root, f)
            try: same = json.load(open(q, encoding="utf-8")).get("id") == d["id"]
            except Exception: same = False
            if same: open(q, "w", encoding="utf-8").write(blob)
print("бэкап:", bk)
