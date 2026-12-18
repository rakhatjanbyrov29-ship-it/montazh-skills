"""Шаг 1. Логотип (PNG/JPG) -> маска -> контуры (potrace) -> JSON с контурами + текстура с цветами.
Запуск: python3 prep_logo.py <logo> <workdir>
"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from svgpathtools import svg2paths2

src, wd = sys.argv[1], sys.argv[2]
os.makedirs(wd, exist_ok=True)

im = Image.open(src).convert('RGBA')
a = np.array(im)[..., 3].astype(float) / 255
rgb = np.array(im)[..., :3].astype(float)
if a.min() > 0.98:  # no transparency: key out the background colour taken from the corners
    corners = np.concatenate([rgb[:8, :8].reshape(-1, 3), rgb[:8, -8:].reshape(-1, 3), rgb[-8:, :8].reshape(-1, 3), rgb[-8:, -8:].reshape(-1, 3)])
    bgc = np.median(corners, 0)
    d = np.sqrt(((rgb - bgc) ** 2).sum(-1))
    a = np.clip((d - 40) / 60, 0, 1)
mask = a >= 0.5
# drop tiny specks (noise / glow residue)
lab, n = ndimage.label(mask)
if n:
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.nonzero(sizes >= max(8, mask.sum() * 0.0002))[0])
    mask = keep
ys, xs = np.nonzero(mask)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
pad = 8
x0, y0 = max(0, x0 - pad), max(0, y0 - pad); x1, y1 = min(mask.shape[1], x1 + pad), min(mask.shape[0], y1 + pad)
mask_c = mask[y0:y1, x0:x1]; rgb_c = rgb[y0:y1, x0:x1]
H, W = mask_c.shape
UP = int(min(20, max(2, np.ceil(4000 / max(W, H)))))  # supersampling: contour mask ~4000 px for any source size

# smooth upscaled mask -> potrace
m_up = Image.fromarray((mask_c * 255).astype('uint8')).resize((W * UP, H * UP), Image.BICUBIC).filter(ImageFilter.GaussianBlur(UP * 0.6))
m_bin = (np.array(m_up) >= 128)
Image.fromarray(((~m_bin) * 255).astype('uint8')).save(os.path.join(wd, 'mask.pbm'))  # potrace traces black
subprocess.run(['potrace', '-s', '-t', '4', '-a', '1.0', '-O', '0.2', '-o', os.path.join(wd, 'logo.svg'), os.path.join(wd, 'mask.pbm')], check=True)

# svg -> polygons in pixel coords of the upscaled mask (potrace svg has transform scale(0.1,-0.1) + translate)
import re
svg_txt = open(os.path.join(wd, 'logo.svg')).read()
tr = re.search(r'translate\(([-\d.]+),([-\d.]+)\)\s*scale\(([-\d.]+),([-\d.]+)\)', svg_txt)
tx, ty, sx, sy = map(float, tr.groups())
paths, attrs, _ = svg2paths2(os.path.join(wd, 'logo.svg'))
loops = []
def dp_simplify(P, eps):
    # Douglas-Peucker on a closed loop (split at farthest pair)
    def rdp(Q):
        if len(Q) < 3: return Q
        a, b = Q[0], Q[-1]; ab = b - a; L = np.hypot(*ab) + 1e-9
        R = Q - a; d = np.abs(ab[0] * R[:, 1] - ab[1] * R[:, 0]) / L
        i = int(np.argmax(d))
        if d[i] > eps and 0 < i < len(Q) - 1: return np.vstack([rdp(Q[:i + 1])[:-1], rdp(Q[i:])])
        return np.vstack([a, b])
    j = int(np.argmax(((P - P[0]) ** 2).sum(1)))
    A = rdp(np.vstack([P[:j + 1]])); B = rdp(np.vstack([P[j:], P[:1]]))
    return np.vstack([A[:-1], B[:-1]])
for p in paths:
    for sub in p.continuous_subpaths():
        L = sub.length()
        n = max(16, int(L * abs(sx) / 3))  # ~3 px (upscaled) per point
        pts = [sub.point(i / n) for i in range(n)]
        poly = np.array([[tx + z.real * sx, ty + z.imag * sy] for z in pts])
        loops.append(dp_simplify(poly, 0.35).tolist())
json.dump({'w': W * UP, 'h': H * UP, 'loops': loops}, open(os.path.join(wd, 'contours.json'), 'w'))

# colour texture: upscale, push colours outward so bevels never pick up background
a_c = a[y0:y1, x0:x1]
core = ndimage.binary_erosion(mask_c & (a_c >= 0.98), iterations=2)
if core.sum() < mask_c.sum() * 0.3: core = ndimage.binary_erosion(mask_c, iterations=2)
dist, (iy, ix) = ndimage.distance_transform_edt(~core, return_indices=True)
rgb_f = rgb_c[iy, ix]
k = min(UP, 4096 / max(W, H))
tex = Image.fromarray(rgb_f.astype('uint8')).resize((round(W * k), round(H * k)), Image.LANCZOS)
tex.save(os.path.join(wd, 'texture.png'))
# side colour = mean logo colour, a bit darker
mean = rgb_c[core].mean(0) / 255
json.dump({'side': list(mean), 'aspect': W / H}, open(os.path.join(wd, 'meta.json'), 'w'))
print('prep ok', W, H, len(loops), 'loops')
