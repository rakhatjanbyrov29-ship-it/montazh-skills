import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
print("canvas", d.get("canvas_config"), "fps", d.get("fps"), "duration_s", d.get("duration", 0) / 1e6)
mats = d["materials"]
vids = {m["id"]: m for m in mats.get("videos", [])}
auds = {m["id"]: m for m in mats.get("audios", [])}
texts = {m["id"]: m for m in mats.get("texts", [])}
effs = {m["id"]: m for m in mats.get("effects", [])}
for m in mats.get("effects", []):
    print("EFFECT", m.get("type"), m.get("name"), m.get("path", "")[:120])
for i, t in enumerate(d["tracks"]):
    segs = t.get("segments", [])
    print(f"\nTRACK {i} type={t['type']} name={t.get('name','')} attr={t.get('attribute')} flag={t.get('flag')} segs={len(segs)}")
    for s in segs[:400]:
        mid = s["material_id"]
        tt = s["target_timerange"]; st = s.get("source_timerange") or {}
        name = ""
        if mid in vids: name = vids[mid].get("path", "") + " [" + vids[mid].get("type", "") + "]"
        elif mid in auds: name = auds[mid].get("path", "") or auds[mid].get("name", "")
        elif mid in texts: name = "TEXT " + texts[mid].get("content", "")[:60]
        else:
            for k, arr in mats.items():
                if isinstance(arr, list):
                    for m in arr:
                        if isinstance(m, dict) and m.get("id") == mid:
                            name = f"{k}:{m.get('name', m.get('type', ''))}"
        print(f"  tgt {tt['start']/1e6:8.3f}+{tt['duration']/1e6:7.3f}  src {st.get('start',0)/1e6:8.3f}  spd {s.get('speed',1)}  {name}")
