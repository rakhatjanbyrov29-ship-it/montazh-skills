import os
# Итоговая вставка, НЕ трогая то, что пользователь оставил:
#  - у 01_call/04_auto/16_result/34_chain на дорожках «Эффекты A/B» меняется только файл (исправленные версии из v3);
#  - новые сцены (v4) ложатся на новые дорожки «Эффекты C/D»;
#  - в «Звуки эффектов» подставляется общий звук на весь ролик (sfx_full.wav).
import json, sys, os, shutil, uuid, copy, subprocess, time
P = os.path.expandvars(r"%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\\" + os.environ.get("PROJECT", "ютуб"))
R = os.getcwd(); V3, V4 = os.path.join(R, "эффекты_v3"), os.path.join(R, "эффекты_v4")
if os.path.exists(os.path.join(P, ".locked")): sys.exit("Проект открыт в CapCut — закрой CapCut.")
nid = lambda: str(uuid.uuid4()).upper(); fwd = lambda p: p.replace("\\", "/"); US = lambda s: int(round(s * 1e6))
def dur_us(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, check=True)
    return int(float(r.stdout.strip()) * 1e6)
bk = os.path.join(R, "бэкапы", "бэкап_ютуб_" + time.strftime("%Y%m%d_%H%M%S"))
shutil.copytree(P, bk, ignore=shutil.ignore_patterns(".locked"))
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
M, T = d["materials"], d["tracks"]
byid = {m["id"]: (k, m) for k, v in M.items() if isinstance(v, list) for m in v if isinstance(m, dict) and "id" in m}
if any(t.get("name") in ("Эффекты C", "Эффекты D") for t in T): sys.exit("Дорожки C/D уже есть — вставка уже была.")
A = [t for t in T if t.get("name") in ("Эффекты A", "Эффекты B")]
# 1) исправленные версии оставленных сцен
fix = {p["name"]: p["file"] for p in json.load(open(os.path.join(V3, "pieces.json"), encoding="utf-8"))["pieces"]}
for t in A:
    for s in t["segments"]:
        _, m = byid[s["material_id"]]; base = os.path.basename(m["path"]).replace("_v.mov", ".mov")[:-4]
        if base in fix:
            nd = dur_us(fix[base]); m.update(path=fwd(fix[base]), material_name=os.path.basename(fix[base]), duration=nd)
            if s["source_timerange"]["start"] + s["source_timerange"]["duration"] > nd:
                print("  ! короче, подрезаю:", base); s["source_timerange"]["duration"] = s["target_timerange"]["duration"] = nd - s["source_timerange"]["start"]
            print("заменён файл:", base, "->", os.path.basename(fix[base]))
# 2) новые сцены на C/D
tpl_tr = A[0]; tpl_seg = tpl_tr["segments"][0]
def clone_refs(seg):
    out = []
    for r in seg["extra_material_refs"]:
        if r not in byid: continue
        k, m = byid[r]; c = copy.deepcopy(m); c["id"] = nid(); M[k].append(c); byid[c["id"]] = (k, c); out.append(c["id"])
    return out
def video_mat(path):
    _, tpl = byid[tpl_seg["material_id"]]; m = copy.deepcopy(tpl)
    m.update(id=nid(), path=fwd(path), material_name=os.path.basename(path), duration=dur_us(path), local_material_id=str(uuid.uuid4()))
    if "unique_id" in m: m["unique_id"] = uuid.uuid4().hex
    M["videos"].append(m); byid[m["id"]] = ("videos", m); return m["id"]
new = []
for name in ("Эффекты C", "Эффекты D"):
    t = copy.deepcopy({k: v for k, v in tpl_tr.items() if k != "segments"}); t.update(id=nid(), name=name, is_default_name=False, segments=[]); new.append(t)
ends = [0, 0]
for pc in sorted(json.load(open(os.path.join(V4, "pieces.json"), encoding="utf-8"))["pieces"], key=lambda p: p["s"]):
    mid = video_mat(pc["file"]); du = byid[mid][1]["duration"]; st = US(pc["s"])
    k = 0 if st >= ends[0] else 1; ends[k] = st + du
    s = copy.deepcopy(tpl_seg)
    s.update(id=nid(), material_id=mid, extra_material_refs=clone_refs(tpl_seg), source_timerange={"start": 0, "duration": du},
             target_timerange={"start": st, "duration": du}, common_keyframes=[], keyframe_refs=[], speed=1.0, visible=True)
    s["clip"] = {"scale": {"x": 1.0, "y": 1.0}, "rotation": 0.0, "transform": {"x": 0.0, "y": 0.0}, "flip": {"vertical": False, "horizontal": False}, "alpha": 1.0}
    new[k]["segments"].append(s); print("добавлено:", pc["name"], pc["s"], "->", new[k]["name"])
i = T.index(A[-1]) + 1
for t in reversed(new): T.insert(i, t)
# 3) общий звук
sfx = os.path.join(V4, "sfx_full.wav")
at = next(t for t in T if t.get("name") == "Звуки эффектов"); seg = at["segments"][0]; _, am = byid[seg["material_id"]]
main = next(t for t in T if t["type"] == "video")
vend = max(s["target_timerange"]["start"] + s["target_timerange"]["duration"] for s in main["segments"])
sd = min(dur_us(sfx), vend)
am.update(path=fwd(sfx), name=os.path.basename(sfx), duration=dur_us(sfx), type="extract_music", category_name="local", app_id=0)
for k in ("effect_id", "request_id", "category_id", "music_id", "third_resource_id"):
    if k in am: am[k] = ""
if "unique_id" in am: am["unique_id"] = uuid.uuid4().hex
seg.update(source_timerange={"start": 0, "duration": sd}, target_timerange={"start": 0, "duration": sd}, volume=1.0)
for n, t in enumerate(T):
    for s in t["segments"]: s["track_render_index"] = n
blob = json.dumps(d, ensure_ascii=False); written = []
for root, _, files in os.walk(P):
    for f in files:
        if f in ("draft_content.json", "template-2.tmp", "template.tmp"):
            q = os.path.join(root, f)
            try: same = json.load(open(q, encoding="utf-8")).get("id") == d["id"]
            except Exception: same = False
            if same: open(q, "w", encoding="utf-8").write(blob); written.append(os.path.relpath(q, P))
print("бэкап:", bk); print("дорожки:", [(t.get("name") or t["type"], len(t["segments"])) for t in T]); print("записано:", written)
