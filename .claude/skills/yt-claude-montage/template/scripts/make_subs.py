# work/lines.txt (исправленный текст) + work/words.json (время слов) -> work/subs.json и work/субтитры.srt
# Куски по 1–3 слова, ключевые слова розовым. Где идёт полноэкранная вставка (data-kind="full" в video.html) — субтитров нет.
import json, re, sys
W = json.load(open("work/words.json", encoding="utf-8"))["words"]
html = open("video.html", encoding="utf-8").read()
FULL = [(float(a), float(b)) for a, b in re.findall(r"S\('\w+', ([\d.]+), ([\d.]+), \{ full: 1", html)]
NOSUB = []
KEY = re.compile(r"(claude|capcut|проксима|youtube|instagram|tiktok|\d[\d\s]*|\$20|20 доллар\w*|ақша\w*|монтаж\w*|скилл\w*|промпт\w*|вау|бум|обучение\w*|сілтеме\w*|описание\w*|комментари\w*|after effects|premiere pro|davinci|wildberries|маркетплейс|көк мұхит|ии|рилс\w*|тегін|грамотно|7 жыл)", re.I)
subs = []
for ln in open("work/lines.txt", encoding="utf-8"):
    ln = ln.strip()
    if not ln: continue
    a, b, text = ln.split("|", 2); a, b = float(a), float(b)
    toks = [t for t in text.split() if t not in ("—", "-", "...")]
    # куски: до 3 слов, разрыв после знаков препинания
    chunks, cur = [], []
    for t in toks:
        cur.append(t)
        if len(cur) == 3 or re.search(r"[,.!?:;»]$", t) and len(cur) >= 2 or len(" ".join(cur)) > 18:
            chunks.append(cur); cur = []
    if cur:
        if chunks and len(cur) == 1 and len(" ".join(chunks[-1] + cur)) <= 22: chunks[-1] += cur
        else: chunks.append(cur)
    ws = [w for w in W if w["s"] >= a - 0.15 and w["s"] <= b + 0.1]
    N = sum(len(c) for c in chunks); k = 0; starts = []
    for c in chunks:
        if ws: starts.append(ws[min(len(ws) - 1, round(k * len(ws) / N))]["s"])
        else: starts.append(a + (b - a) * k / N)
        k += len(c)
    starts[0] = max(a, starts[0])
    for i, c in enumerate(chunks):
        s = starts[i]; e = starts[i + 1] if i + 1 < len(chunks) else b + 0.15
        e = max(e, s + 0.35)
        t = " ".join(c).strip(" ,").upper()
        t = re.sub(r"[.]+$", "", t)
        subs.append({"s": round(s, 3), "e": round(e, 3), "t": t})
# склейка соседних, без перекрытий
subs.sort(key=lambda x: x["s"])
for i in range(len(subs) - 1):
    if subs[i]["e"] > subs[i + 1]["s"]: subs[i]["e"] = subs[i + 1]["s"]
    if subs[i + 1]["s"] - subs[i]["e"] < 0.25: subs[i]["e"] = subs[i + 1]["s"]
hide = FULL + NOSUB
out = []
for sb in subs:
    if any(sb["s"] < y - 0.05 and sb["e"] > x + 0.05 for x, y in hide):
        # обрезать по краю вставки, если кусок заметный остаётся
        for x, y in hide:
            if sb["s"] < x < sb["e"] and x - sb["s"] > 0.4: sb = dict(sb, e=x)
            elif sb["s"] < y < sb["e"] and sb["e"] - y > 0.4: sb = dict(sb, s=y)
        if any(sb["s"] < y - 0.05 and sb["e"] > x + 0.05 for x, y in hide): continue
    pk = [[m.start(), m.end()] for m in KEY.finditer(sb["t"])]
    sb["pk"] = pk
    out.append(sb)
json.dump({"subs": out}, open("work/subs.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
def tc(x): h = int(x // 3600); m = int(x % 3600 // 60); s = x % 60; return f"{h:02d}:{m:02d}:{int(s):02d},{int(round((s % 1) * 1000)):03d}"
open("work/субтитры.srt", "w", encoding="utf-8").write("\n".join(f"{i+1}\n{tc(s['s'])} --> {tc(s['e'])}\n{s['t']}\n" for i, s in enumerate(out)))
print("субтитров:", len(out), "скрыто под вставками:", len(subs) - len(out))
