import json, os, sys
for fol in sys.argv[1:]:
    p = os.path.join(r"C:\Users\nur_s\Videos\ютуб эффекты", fol, "pieces.json")
    out = open(r"C:\Users\nur_s\Videos\ютуб эффекты\work\o.txt", "a", encoding="utf-8")
    if not os.path.exists(p): print(fol, "нет pieces.json", file=out); continue
    d = json.load(open(p, encoding="utf-8-sig"))
    print(fol, [k for k in d], file=out)
    for x in d["pieces"]:
        print(" ", {k: (v if not isinstance(v, str) else v[-40:]) for k, v in x.items()}, file=out)
