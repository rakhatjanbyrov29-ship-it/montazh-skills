# заменяет сцены S('имя', ...) целиком блоками из work/blocks.js; DELETE=имена через запятую — удалить сцены
import re, sys, os
f = "video.html"; c = open(f, encoding="utf-8").read()
blocks = open("work/blocks.js", encoding="utf-8").read().split("//@@")[1:]
def span(name):
    a = c.find(f"S('{name}'")
    if a < 0: a = c.find(f"KW('{name}'")
    if a < 0: return None
    m = re.compile(r"\n(S\(|KW\(|/\*)").search(c, a + 5)
    return a, m.start() + 1
for b in blocks:
    name, body = b.split("\n", 1)
    sp = span(name.strip())
    if not sp: print("НЕТ", name); continue
    c = c[:sp[0]] + body.rstrip() + "\n" + c[sp[1]:]
    print("заменено", name.strip())
for name in [x for x in os.environ.get("DELETE", "").split(",") if x]:
    sp = span(name)
    if sp: c = c[:sp[0]] + c[sp[1]:]; print("удалено", name)
open(f, "w", encoding="utf-8").write(c)
