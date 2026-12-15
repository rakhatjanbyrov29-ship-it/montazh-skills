# Готовит картинки для PowerPoint: фоны с затемнением и обрезанные фото под рамки.
import json, os, subprocess, sys
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "build", "pptx-img"); os.makedirs(OUT, exist_ok=True)
data = json.loads(subprocess.check_output(["node", "-e",
  "global.window={};require(process.argv[1]);process.stdout.write(JSON.stringify(window.DECK))", os.path.join(ROOT, "data.js")]))
json.dump(data, open(os.path.join(ROOT, "build", "data.json"), "w"), ensure_ascii=False)

def hexrgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def shade(img, theme, final=False):
    w, h = img.size; ov = Image.new("RGBA", (w, h)); px = ov.load()
    if final:
        navy = hexrgb("#081C30")
        for y in range(h):
            t = y / h; a = 0.05 if t < .3 else (0.05 + (t - .3) / .32 * .5 if t < .62 else .55 + (t - .62) / .38 * .39)
            for x in range(0, w):
                ax = max(0, .55 * (1 - x / (w * .6)))
                A = 1 - (1 - a) * (1 - ax)
                px[x, y] = navy + (int(A * 255),)
    else:
        if theme == "dark": c0, c1, c2, a = hexrgb("#081C30"), hexrgb("#081C30"), hexrgb("#123650"), (.92, .62, .45)
        else: c0, c1, c2, a = hexrgb("#F5F3EE"), hexrgb("#F5F3EE"), hexrgb("#C5B79E"), (.9, .66, .5)
        for x in range(w):
            t = x / w
            if t < .5: k = t / .5; c = tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(3)); al = a[0] + (a[1] - a[0]) * k
            else: k = (t - .5) / .5; c = tuple(int(c1[i] + (c2[i] - c1[i]) * k) for i in range(3)); al = a[1] + (a[2] - a[1]) * k
            for y in range(h): px[x, y] = c + (int(al * 255),)
    return Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")

def cover(src, W, H, pos="50% 50%"):
    im = Image.open(os.path.join(ROOT, src)).convert("RGB")
    px_, py_ = [float(v.strip("%")) / 100 for v in pos.split()]
    s = max(W / im.width, H / im.height); nw, nh = round(im.width * s), round(im.height * s)
    im = im.resize((nw, nh), Image.LANCZOS)
    x = round((nw - W) * px_); y = round((nh - H) * py_)
    return im.crop((x, y, x + W, y + H))

def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m); return out

res = {}
for i, s in enumerate(data["slides"]):
    n = f"{i+1:02d}"
    if s["id"] == "final":
        bg = shade(cover(s["photo"]["src"], 1920, 1080, s["photo"].get("pos", "50% 50%")), "dark", True)
    else:
        bg = shade(Image.open(os.path.join(ROOT, "assets/bg", s["bg"] + ".jpg")).convert("RGB").resize((1920, 1080)), s["theme"])
    bg.save(f"{OUT}/bg-{n}.jpg", quality=86)

# frames: slide -> list of (key, src, pos, x, y, w, h, radius) — same geometry as deck.css
def frames(s):
    i = s["id"]
    if i == "title": return [("portrait", s["portrait"], 1200, 120, 620, 840, 24)]
    if i == "goals": return [("photo", s["photo"], 1000, 100, 820, 880, 20)]
    if i == "overview":
        g = [(100, 240, 1000, 740), (1130, 240, 690, 390), (1130, 660, 330, 320), (1490, 660, 330, 320)]
        return [(f"p{j}", p) + g[j] + (20,) for j, p in enumerate(s["photos"][:4])]
    if i == "quality":
        g = [(1300, 100, 520, 330), (1300, 460, 520, 520)]
        return [(f"p{j}", p) + g[j] + (20,) for j, p in enumerate(s["photos"][:2])]
    if i == "history":
        g = [(100, 290, 1020, 580), (1160, 290, 320, 580), (1500, 290, 320, 580)]
        return [(f"p{j}", p) + g[j] + (20,) for j, p in enumerate(s["photos"][:3])]
    if i == "education":
        n = len(s["cards"][:4]); w = (1720 - 28 * (n - 1)) / n
        return [(f"p{j}", c, 100 + j * (w + 28), 250, w, 730, 20) for j, c in enumerate(s["cards"][:4])]
    if i == "cooperation": return [("p0", s["photo"], 680, 100, 1140, 880, 20), ("p1", s["photo2"], 100, 690, 520, 290, 18)]
    if i == "achievements":
        return [(f"a{j}", {"src": it["photo"], "pos": "50% 50%", "contain": True}, 126 + j * 587, 306, 494, 360, 16) for j, it in enumerate(s["items"][:3]) if it.get("photo")]
    return []
for i, s in enumerate(data["slides"]):
    lst = []
    for k, p, x, y, w, h, r in frames(s):
        sc = 1.25; W, H = round(w * sc), round(h * sc)
        im = cover(p["src"], W, H, p.get("pos", "50% 50%"))
        fn = f"{OUT}/s{i+1:02d}-{k}.png"; rounded(im, round(r * sc)).save(fn, optimize=True)
        lst.append({"key": k, "file": fn, "x": x, "y": y, "w": w, "h": h})
    res[i] = lst
json.dump(res, open(os.path.join(ROOT, "build", "frames.json"), "w"))
print("ok")
