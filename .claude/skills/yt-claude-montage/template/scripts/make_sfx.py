# Дополнительные звуки (синтез, без лицензий): riser, sub, shimmer, swish, key, notif, reverse
import numpy as np, wave, os, sys
SR = 48000
out = sys.argv[1]
rng = np.random.default_rng(3)
def save(name, x):
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.9
    w = wave.open(os.path.join(out, name + ".wav"), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
def lp(x, a):  # one-pole lowpass, a in (0,1)
    y = np.zeros_like(x); acc = 0.0
    for i, v in enumerate(x): acc += a * (v - acc); y[i] = acc
    return y
def env(n, att, rel):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(att, 1e-4)); e *= np.minimum(1, (n / SR - t) / max(rel, 1e-4)); return np.clip(e, 0, 1)
# riser 1.6 s: шум с нарастающим фильтром + восходящий тон
n = int(1.6 * SR); t = np.arange(n) / SR; k = t / t[-1]
noise = rng.standard_normal(n)
cut = 0.01 + 0.25 * k ** 2
r = np.zeros(n); acc = 0.0
for i in range(n): acc += cut[i] * (noise[i] - acc); r[i] = acc
tone = np.sin(2 * np.pi * np.cumsum(180 + 900 * k ** 2) / SR) * 0.25
save("riser", (r * 2.5 + tone) * k ** 2 * env(n, 0.01, 0.03))
# sub boom 1.4 s
n = int(1.4 * SR); t = np.arange(n) / SR
f = 38 + 50 * np.exp(-t * 6)
sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6)
click = lp(rng.standard_normal(n), 0.2) * np.exp(-t * 60) * 0.5
save("sub", sub + click)
# shimmer 2 s: мерцающие колокольчики (космос)
n = int(2.2 * SR); t = np.arange(n) / SR; s = np.zeros(n)
for j, fr in enumerate([1568, 2093, 2637, 3136, 3951, 4699]):
    st = j * 0.09; m = t >= st; tt = t[m] - st
    s[m] += np.sin(2 * np.pi * fr * tt) * np.exp(-tt * 2.2) * (0.5 + 0.5 * np.sin(2 * np.pi * 7 * tt))
save("shimmer", s * env(n, 0.005, 0.3))
# swish мягкий 0.45 s
n = int(0.45 * SR); t = np.arange(n) / SR; k = t / t[-1]
x = rng.standard_normal(n); bell = np.sin(np.pi * k) ** 2
y = np.zeros(n); acc = 0.0; a = 0.03 + 0.12 * bell
for i in range(n): acc += a[i] * (x[i] - acc); y[i] = acc
save("swish", y * bell)
# key — клавиша
n = int(0.06 * SR); t = np.arange(n) / SR
save("key", (rng.standard_normal(n) * np.exp(-t * 180) + np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 300) * 0.4))
# notif — мягкое уведомление (две ноты)
n = int(0.9 * SR); t = np.arange(n) / SR; s = np.zeros(n)
for st, fr in [(0, 1318.5), (0.11, 1975.5)]:
    m = t >= st; tt = t[m] - st; s[m] += (np.sin(2 * np.pi * fr * tt) + 0.3 * np.sin(4 * np.pi * fr * tt)) * np.exp(-tt * 6)
save("notif", s)
# reverse swell 1.2 s (перед ударом)
n = int(1.2 * SR); t = np.arange(n) / SR
x = lp(rng.standard_normal(n), 0.08) * 3 + np.sin(2 * np.pi * 220 * t) * 0.2
save("swell", (x * np.exp(-(t[-1] - t) * 0)) * (t / t[-1]) ** 3 * env(n, 0.01, 0.02))
print("ok")
