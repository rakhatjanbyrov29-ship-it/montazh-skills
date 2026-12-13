# Делает звуки «Звуки эффектов» и «Музыка» локальными файлами (CapCut больше не подменяет их библиотечным звуком).
# usage: python fix_audio.py "<проект>" "<sfx.wav>" "<music.wav>"
import json, sys, os, shutil, time, subprocess
P, SFX, MUS = sys.argv[1:4]
if os.path.exists(os.path.join(P, ".locked")): sys.exit("Проект открыт в CapCut — закрой CapCut.")
shutil.copy(os.path.join(P, "draft_content.json"), os.path.join(P, f"draft_content.before_audiofix_{time.strftime('%H%M%S')}.json"))
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
A = {m["id"]: m for m in d["materials"]["audios"]}
def dur(p): return int(float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout) * 1e6)
for t in d["tracks"]:
    if t["type"] != "audio" or t.get("name") not in ("Звуки эффектов", "Музыка"): continue
    src = SFX if t["name"] == "Звуки эффектов" else MUS
    for s in t["segments"]:
        m = A[s["material_id"]]
        for k in ("effect_id", "request_id", "category_id", "music_id", "third_resource_id", "source_from", "team_id", "intensifies_path", "formula_id"):
            if k in m: m[k] = ""
        for k in ("app_id",):
            if k in m: m[k] = 0
        m.update(type="extract_music", category_name="local", path=src.replace("\\", "/"), name=os.path.basename(src), duration=dur(src))
        s["volume"] = 1.0; s["last_nonzero_volume"] = 1.0
        print(t["name"], "->", m["path"])
blob = json.dumps(d, ensure_ascii=False)
for root, _, files in os.walk(P):
    for f in files:
        if f in ("draft_content.json", "template-2.tmp", "template.tmp"):
            q = os.path.join(root, f)
            try: same = json.load(open(q, encoding="utf-8")).get("id") == d["id"]
            except Exception: same = False
            if same: open(q, "w", encoding="utf-8").write(blob)
