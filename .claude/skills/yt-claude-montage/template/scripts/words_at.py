import json, sys
w = json.load(open("work/words.json", encoding="utf-8")); w = w if isinstance(w, list) else w["words"]
out = open("work/o.txt", "w", encoding="utf-8")
for rng in sys.argv[1:]:
    a, b = map(float, rng.split("-"))
    print(rng, " ".join(f"{x['w']}@{x['s']}" for x in w if a <= x["s"] < b), file=out)
