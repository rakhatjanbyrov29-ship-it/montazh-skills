# work/music.wav -> work/music_mix.wav: громкость по смыслу (тишина в звонке, провалы перед панчлайнами, подъём на вставках)
import wave, numpy as np, re, sys
w = wave.open("work/music.wav", "rb"); sr = w.getframerate(); ch = w.getnchannels()
x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32).reshape(-1, ch) / 32768
x = x / (np.max(np.abs(x)) + 1e-9) * 0.9
html = open("video.html", encoding="utf-8").read()
FULL = [(float(a), float(b)) for a, b in re.findall(r"S\('\w+', ([\d.]+), ([\d.]+), \{ full: 1", html)]
SPEECH, LIFT = 0.13, 0.20
pts = [(0, 0.0), (18.0, 0.0), (18.25, LIFT)]
# подъём на полноэкранных вставках
t = np.arange(len(x)) / sr
g = np.full(len(x), SPEECH, np.float32)
for a, b in FULL:
    if a < 18: continue
    k = np.clip(np.minimum((t - a) / 0.4, (b - t) / 0.6), 0, 1); g = np.maximum(g, SPEECH + (LIFT - SPEECH) * k)
g[t < 18.2] = 0.0
# провалы перед панчлайнами: (начало тишины, удар) — музыка уходит в ноль и возвращается на ударе
for a, b in [(86.4, 87.55), (139.7, 140.55), (372.2, 374.85), (454.2, 456.45)]:
    k = np.clip(np.minimum((t - a) / 0.35, (b - t) / 0.05), 0, 1)
    g = g * (1 - k)
    post = (t >= b) & (t < b + 2.5)
    g[post] = np.maximum(g[post], LIFT * 1.2 * np.clip(1 - (t[post] - b) / 2.5, 0, 1) + SPEECH)
# финал: плавный уход
g *= np.clip((493.2 - t) / 3.0, 0, 1)
# сглаживание 50 мс
win = int(sr * 0.05); g = np.convolve(g, np.ones(win) / win, mode="same")
y = (x * g[:, None]).clip(-1, 1)
o = wave.open("work/music_mix.wav", "wb"); o.setnchannels(ch); o.setsampwidth(2); o.setframerate(sr)
o.writeframes((y * 32767).astype(np.int16).tobytes()); o.close()
print("ok", len(FULL), "вставок")
