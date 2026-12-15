# Обрезает фото под рамку слайда с учётом точки фокуса (object-position), чтобы в PowerPoint фото было отдельным объектом.
import json, sys, os
from PIL import Image
jobs = json.load(open(sys.argv[1]))
for j in jobs:
    im = Image.open(j['src']).convert('RGB')
    W, H = im.size; fw, fh = j['w'], j['h']
    px, py = j['px'], j['py']
    s = max(fw / W, fh / H)
    cw, ch = fw / s, fh / s
    x0 = (W - cw) * px; y0 = (H - ch) * py
    c = im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch)))
    tw = min(round(fw * 1.25), c.width); th = round(tw * fh / fw)
    c = c.resize((tw, th), Image.LANCZOS)
    c.save(j['out'], quality=88, optimize=True, progressive=True)
print(len(jobs), 'photos')
