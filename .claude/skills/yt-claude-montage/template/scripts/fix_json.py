import json, sys
p = sys.argv[1]
s = open(p, encoding="utf-8-sig").read()
try:
    s2 = s.encode("cp1251").decode("utf-8")
except Exception as e:
    s2 = s
d = json.loads(s2)
d["sfx"] = d["sfx"].replace("sfx.wav", "sfx_mix.wav") if not d["sfx"].endswith("sfx_mix.wav") else d["sfx"]
json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(d["pieces"][0]["file"], d["sfx"], len(d["pieces"]))
