# Добавляет в проект CapCut: дорожку «Субтитры» (настоящие тексты CapCut — их можно править) и дорожку «Музыка».
# Старые дорожки с этими именами заменяются. Бэкап делает patch_capcut.py (запускать сразу после него) — здесь ещё один, лёгкий.
# usage: python patch_extra.py "<проект>" work/subs.json ["<music.wav>" "<music_vol>"]
import json, sys, os, uuid, copy, subprocess, shutil, time
P, SUBS = sys.argv[1], sys.argv[2]
MUSIC = sys.argv[3] if len(sys.argv) > 3 else None
MVOL = float(sys.argv[4]) if len(sys.argv) > 4 else 0.25
if os.path.exists(os.path.join(P, ".locked")): sys.exit("Проект открыт в CapCut — закрой CapCut и запусти снова.")
ROOT = os.path.dirname(P.rstrip("\\/"))
TPL_TEXT = os.path.join(ROOT, "1103", "draft_content.json")
FONT = "C:/Users/nur_s/AppData/Local/Microsoft/Windows/Fonts/Gotham Black.ttf"
nid = lambda: str(uuid.uuid4()).upper()
US = lambda s: int(round(s * 1e6))
shutil.copy(os.path.join(P, "draft_content.json"), os.path.join(P, f"draft_content.before_extra_{time.strftime('%H%M%S')}.json"))
d = json.load(open(os.path.join(P, "draft_content.json"), encoding="utf-8"))
M, T = d["materials"], d["tracks"]
for t in [t for t in T if t.get("name") in ("Субтитры", "Музыка")]: T.remove(t)

td = json.load(open(TPL_TEXT, encoding="utf-8"))
ttr = next(t for t in td["tracks"] if t["type"] == "text")
tseg0 = ttr["segments"][0]
tby = {m["id"]: (k, m) for k, v in td["materials"].items() if isinstance(v, list) for m in v if isinstance(m, dict) and "id" in m}
_, tmat0 = tby[tseg0["material_id"]]

def hexrgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
subs = json.load(open(SUBS, encoding="utf-8"))
track = copy.deepcopy({k: v for k, v in ttr.items() if k != "segments"}); track.update(id=nid(), name="Субтитры", is_default_name=False, segments=[])
for sb in subs["subs"]:
    text = sb["t"]; n = len(text)
    # стили по диапазонам: белый, розовые — ключевые слова
    marks = sorted(sb.get("pk", []))
    cuts, pos = [], 0
    for a, b in marks:
        if a > pos: cuts.append((pos, a, "#FFFFFF"))
        cuts.append((a, b, "#FF7EB6")); pos = b
    if pos < n: cuts.append((pos, n, "#FFFFFF"))
    # CapCut считает диапазоны в UTF-16 — для кириллицы это совпадает с символами
    styles = [{"fill": {"alpha": 1.0, "content": {"render_type": "solid", "solid": {"alpha": 1.0, "color": hexrgb(c)}}},
               "font": {"id": "", "path": FONT}, "size": sb.get("size", 10.0), "range": [a, b],
               "shadows": [{"diffuse": 0.25, "alpha": 0.55, "distance": 4.0, "content": {"solid": {"color": [0, 0, 0]}}, "angle": -60.0}]}
              for a, b, c in cuts]
    m = copy.deepcopy(tmat0)
    m.update(id=nid(), type="text", content=json.dumps({"text": text, "styles": styles}, ensure_ascii=False),
             base_content="", recognize_text="", words={"start_time": [], "end_time": [], "text": []},
             font_path=FONT, font_size=sb.get("size", 10.0), text_color="#FFFFFF", has_shadow=True, shadow_color="#000000",
             shadow_alpha=0.55, shadow_smoothing=0.6, shadow_distance=4.0, letter_spacing=0.0, line_spacing=0.0,
             line_max_width=0.9, alignment=1, group_id="", language="", add_type=0, recognize_task_id="")
    M.setdefault("texts", []).append(m)
    anim = {"id": nid(), "type": "sticker_animation", "animations": [], "multi_language_current": "none"}
    M.setdefault("material_animations", []).append(anim)
    s = copy.deepcopy(tseg0)
    s.update(id=nid(), material_id=m["id"], extra_material_refs=[anim["id"]],
             target_timerange={"start": US(sb["s"]), "duration": US(sb["e"] - sb["s"])}, keyframe_refs=[], common_keyframes=[])
    s["clip"] = {"scale": {"x": 1.0, "y": 1.0}, "rotation": 0.0, "transform": {"x": sb.get("x", 0.0), "y": sb.get("y", -0.74)},
                 "flip": {"vertical": False, "horizontal": False}, "alpha": 1.0}
    track["segments"].append(s)
if subs["subs"]: T.append(track)

if MUSIC:
    def dur_us(path):
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, check=True)
        return int(float(r.stdout.strip()) * 1e6)
    atr = next(t for t in T if t.get("name") == "Звуки эффектов")
    aseg = atr["segments"][0]
    by = {m["id"]: (k, m) for k, v in M.items() if isinstance(v, list) for m in v if isinstance(m, dict) and "id" in m}
    _, am = by[aseg["material_id"]]; am = copy.deepcopy(am)
    du = min(dur_us(MUSIC), d["duration"])
    am.update(id=nid(), name=os.path.basename(MUSIC), path=MUSIC.replace("\\", "/"), duration=dur_us(MUSIC))
    if "unique_id" in am: am["unique_id"] = uuid.uuid4().hex
    for _k in ("effect_id", "request_id", "category_id", "music_id", "third_resource_id"):
        if _k in am: am[_k] = ""
    am.update(type="extract_music", category_name="local", app_id=0)
    M["audios"].append(am)
    refs = []
    for r in aseg["extra_material_refs"]:
        k, mm = by[r]; c = copy.deepcopy(mm); c["id"] = nid(); M[k].append(c); refs.append(c["id"])
    s = copy.deepcopy(aseg)
    s.update(id=nid(), material_id=am["id"], extra_material_refs=refs, source_timerange={"start": 0, "duration": du},
             target_timerange={"start": 0, "duration": du}, volume=MVOL, last_nonzero_volume=MVOL)
    mt = copy.deepcopy({k: v for k, v in atr.items() if k != "segments"}); mt.update(id=nid(), name="Музыка", is_default_name=False, segments=[s])
    T.append(mt)

for i, t in enumerate(T):
    for s in t["segments"]: s["track_render_index"] = i
blob = json.dumps(d, ensure_ascii=False)
for root, _, files in os.walk(P):
    for f in files:
        if f in ("draft_content.json", "template-2.tmp", "template.tmp"):
            q = os.path.join(root, f)
            try: same = json.load(open(q, encoding="utf-8")).get("id") == d["id"]
            except Exception: same = False
            if same: open(q, "w", encoding="utf-8").write(blob)
print("субтитров:", len(subs["subs"]), "| музыка:", bool(MUSIC))
