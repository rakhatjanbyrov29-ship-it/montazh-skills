"""Шаг 3. Фон из утверждённой картинки (assets/background.png): волны мягко и очень медленно
колышутся, бесшовный цикл 8 с / 60 fps, 3840x2160. Рендерится один раз, кэшируется, одинаков для всех логотипов.
python3 background.py <out.mp4> [preview_dir]
"""
import os, subprocess, sys
import numpy as np
import cv2

T = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]; PREV = sys.argv[2] if len(sys.argv) > 2 else None
FPS = int(os.environ.get('LOGO3D_FPS', 60)); FRAMES = FPS * 8
W, H = (int(v) for v in os.environ.get('LOGO3D_RES', '3840x2160').split('x'))
AMP = 12.0 * W / 3840   # 12 px at 4K: very slow, gentle undulation (same look at any resolution)
MARGIN = 1.035      # slight overscan so warped edges never show

src = cv2.imread(os.path.join(T, 'assets', 'background.png'), cv2.IMREAD_COLOR)
sh, sw = src.shape[:2]
k = max(W / sw, H / sh) * MARGIN
big = cv2.resize(src, (round(sw * k), round(sh * k)), interpolation=cv2.INTER_LANCZOS4)
# restore crispness of the dot grids after upscaling (mild unsharp)
blur = cv2.GaussianBlur(big, (0, 0), 2.0 * W / 3840)
big = cv2.addWeighted(big, 1.35, blur, -0.35, 0)
BH, BW = big.shape[:2]
ox, oy = (BW - W) / 2, (BH - H) / 2

xx, yy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
xn, yn = xx / W, yy / H
# waves live at the frame edges; the dark centre stays almost still (logo area)
edge = np.clip(np.sqrt(((xn - 0.5) / 0.5) ** 2 + ((yn - 0.5) / 0.5) ** 2) - 0.25, 0, 1).astype(np.float32)
edge = (0.25 + 0.75 * edge).astype(np.float32)

def frame(f):
    th = 2 * np.pi * f / FRAMES              # full cycle per loop -> seamless
    dx = 0.65 * np.sin(2 * np.pi * (0.9 * yn + 0.35 * xn) - th) + 0.35 * np.sin(2 * np.pi * (1.3 * xn - 0.5 * yn) + th + 1.0)
    dy = 0.65 * np.cos(2 * np.pi * (0.8 * xn + 0.3 * yn) - th) + 0.35 * np.sin(2 * np.pi * (0.6 * yn - 1.1 * xn) + th + 2.0)
    mx = (xx + ox + AMP * edge * dx).astype(np.float32)
    my = (yy + oy + AMP * edge * dy).astype(np.float32)
    return cv2.remap(big, mx, my, interpolation=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

if PREV:
    os.makedirs(PREV, exist_ok=True)
    for f in (0, 120, 240, 360):
        cv2.imwrite(f'{PREV}/bg{f:03d}.jpg', cv2.resize(frame(f), (1920, 1080)), [cv2.IMWRITE_JPEG_QUALITY, 90])
    sys.exit()
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
       '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-x264-params', f'keyint={FPS}', OUT]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for f in range(FRAMES):
    p.stdin.write(frame(f).tobytes())
p.stdin.close(); p.wait()
print('bg ok', OUT)
