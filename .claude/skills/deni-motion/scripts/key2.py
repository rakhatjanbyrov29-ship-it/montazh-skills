# хромакей: фон түсін бұрыштардан анықтайды (жасыл не маджента), компоненттерге бөліп, ең үлкенін (немесе бәрін) қалдырады
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
rgb = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
c = np.concatenate([rgb[:8, :8].reshape(-1, 3), rgb[-8:, -8:].reshape(-1, 3), rgb[:8, -8:].reshape(-1, 3), rgb[-8:, :8].reshape(-1, 3)]).mean(0)
mag = c[1] < c[0] and c[1] < c[2]
dom = (np.minimum(r, b) - g) if mag else (g - np.maximum(r, b))
a = np.clip((80.0 - dom) / (80.0 - 30.0), 0, 1)
solid = ndi.binary_opening(a > 0.5, iterations=1)
lab, n = ndi.label(solid); sizes = ndi.sum(solid, lab, range(1, n + 1))
keep = np.zeros(n + 1, bool); keep[1:] = sizes >= max(4000, sizes.max() * 0.02)
mask = ndi.binary_fill_holes(keep[lab]) if False else keep[lab]
mask = ndi.binary_dilation(mask, iterations=2)
a = a * mask; a = ndi.binary_erosion(a > 0.5, iterations=1).astype(np.float32) * 0.5 + a * 0.5
# despill
if mag:
    lim = g + 8; rgb[..., 0] = np.where(a < 0.99, np.minimum(r, np.maximum(g, b * 0.9) + 20), r); rgb[..., 2] = np.where(a < 0.99, np.minimum(b, np.maximum(g, r * 0.9) + 20), b)
else:
    rgb[..., 1] = np.where(a < 0.99, np.minimum(g, np.maximum(r, b) + 10), g)
ys, xs = np.nonzero(a > 0.02)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
o = np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)[y0:y1, x0:x1]
Image.fromarray(o, 'RGBA').save(out); print(out, o.shape[1], o.shape[0], 'magenta' if mag else 'green')
