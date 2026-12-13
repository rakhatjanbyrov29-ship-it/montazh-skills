#!/usr/bin/env python3
"""Звуковые акценты к графике «Claude урок 2»: один WAV на весь таймлайн (с кадра 0), ставится на свою аудиодорожку.
Только реальные записи CC0 (freesound), без синтеза. Каждый звук стоит на кадре анимации, вычисленном из таймлайна GSAP:
  перелёт камеры → свуш (пик на середине перелёта), плашка «падает» → поп в момент касания, крупный титр → мягкий удар,
  карточка/чип выезжает → тихий поп, пиксельная шторка → глитч, печать текста → тики (≤12 в секунду), счётчик → coin.
Уровни (пик, dBFS) подобраны под голос урока (~−13 LUFS, пики ~0 dBFS)."""
import json, re, subprocess, sys, os
import numpy as np, soundfile as sf

SR = 48000
ROOT = "/Users/deni/Desktop/Claude/work/lesson2-gfx"
LIB = "/Users/deni/Desktop/Claude/work/repeat/sfxlib/"
OUT = f"{ROOT}/renders/u2_sfx_v3.wav"
CUES = f"{ROOT}/sfx/cues.json"
rng = np.random.default_rng(19)

def load(path, a, b, hp=None, lp=None, mono=False, fi=.005, fo=.03):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(a), "-t", str(b - a), "-i", path]
    af = []
    if hp: af.append(f"highpass=f={hp}")
    if lp: af.append(f"lowpass=f={lp}")
    if af: cmd += ["-af", ",".join(af)]
    cmd += ["-ac", "1" if mono else "2", "-ar", str(SR), "-f", "f32le", "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).copy()
    x = x.reshape(-1, 1) if mono else x.reshape(-1, 2)
    if mono: x = np.repeat(x, 2, axis=1)
    n = len(x); f1, f2 = int(fi * SR), int(fo * SR)
    if f1: x[:f1] *= np.linspace(0, 1, f1)[:, None]
    if f2: x[n - f2:] *= np.linspace(1, 0, f2)[:, None]
    x /= max(1e-9, np.abs(x).max())                     # пик = 0 dBFS, уровень задаётся при постановке
    env = np.abs(x).max(axis=1)
    apex = int(np.argmax(np.convolve(env, np.ones(480) / 480, "same")))   # для свушей: самая громкая точка
    return dict(x=x, apex=apex)

S = {
    "wh1": load(LIB + "motion/fs-507466_clean-fast-swoosh.mp3", 0.0, 0.9, hp=150, lp=12000, fi=.01, fo=.15),
    "wh2": load(LIB + "motion/fs-171321_fast-swoosh.mp3", 0.15, 0.62, hp=150, lp=12000, fi=.01, fo=.12),
    "whsoft": load(LIB + "motion/fs-171321_fast-swoosh.mp3", 0.15, 0.62, hp=300, lp=6000, fi=.02, fo=.12),
    "pop": load(LIB + "ui/fs-467951_ui-button-click.mp3", 0.045, 0.123, hp=250, lp=9000, mono=True, fi=.004, fo=.02),
    "tick": load(LIB + "ui/fs-534104_mouse-double-click.mp3", 0.16, 0.30, hp=600, mono=True, fi=.004, fo=.01),
    "hit": load(LIB + "impacts/fs-560156_soft-cinematic-impact.mp3", 0.0, 2.6, hp=30, fi=.006, fo=.9),
    "glitch": load(LIB + "retro/fs-676816_glitch-arcade.mp3", 0.0, 0.7, hp=120, fi=.004, fo=.1),
    "coin": load(LIB + "retro/fs-350868_coin.mp3", 0.0, 0.4, mono=True, fi=.002, fo=.08),
}
LVL = {"whoosh": -18, "whsoft": -26, "pop": -16, "popsoft": -23, "hit": -15, "glitch": -19, "tick": -25, "coin": -20}   # v2: −2…−4 дБ, микс урока уже у 0 dBFS

# мягкий кинематографичный удар — только на главных титрах части А (остальные «падения» — поп)
HITSEL = {"#t_les", "#c_no", "#w_ic", "#m_n", "#m_st", "#n_p"}
def parse(js, t2tl=lambda t: t):
    ev = []
    # перелёты камеры части А (MV 0.75 с): пик свуша — середина перелёта
    for d, ez, t in re.findall(r'tl\.fromTo\("#world",\{[^{}]*\},\{\.\.\.\{[^{}]*\},duration:([\d.]+),ease:"([A-Za-z0-9.]+)"\},([\d.]+)\)', js):
        if ez in ("expo.inOut", "power3.inOut") and abs(float(d) - .75) < 1e-6:   # дрейфы sine.inOut — не перелёты
            ev.append((t2tl(float(t) + float(d) / 2), "whoosh", "flight"))
    # «падающие» плашки и титры (power4.in): звук в момент касания
    for sel, fr, d, t in re.findall(r'tl\.fromTo\("([^"]+)",\{([^{}]*)\},\{[^{}]*?duration:([\d.]+),ease:"power4\.in"[^{}]*\},([\d.]+)\)', js):
        m = re.search(r'scale:([\d.]+)', fr); sc = float(m.group(1)) if m else 1.0
        ev.append((t2tl(float(t) + float(d)), "hit" if sel in HITSEL else "pop", sel))
    # карточки и чипы (back.out): тихий поп чуть после старта
    for sel, t in re.findall(r'tl\.fromTo\("([^"]+)",\{[^{}]*\},\{[^{}]*ease:"back\.out\([\d.]+\)"[^{}]*\},([\d.]+)\)', js):
        ev.append((t2tl(float(t) + .07), "popsoft", sel))
    # пиксельная шторка
    for t in re.findall(r'tl\.fromTo\("#pxw i",\{opacity:0\},\{[^{}]*\},([\d.]+)\)', js):
        ev.append((t2tl(float(t) + .04), "glitch", "pxw"))
    # печать текста: тики по символам, не чаще 12 в секунду
    for n, d, t in re.findall(r'tl\.fromTo\(q[\w]+,\{n:0\},\{n:(\d+),duration:([\d.]+),ease:"none",(?:immediateRender:false,)?onUpdate:.*?\}\},([\d.]+)\);', js):
        n, d, t = int(n), float(d), float(t); step = max(1, int(np.ceil(n / d / 12)))
        for k in range(0, n, step): ev.append((t2tl(t + (k + .5) * d / n), "tick", "type"))
    # счётчик: coin на финальном значении
    for d, t in re.findall(r'tl\.fromTo\(c[\w]+,\{n:0\},\{n:\d+,duration:([\d.]+),ease:"power2\.out",immediateRender:false,onUpdate:.*?\}\},([\d.]+)\);', js):
        ev.append((t2tl(float(t) + float(d) * .8), "coin", "count"))
    return ev

def script(path):
    s = open(path, encoding="utf-8").read()
    return s[s.index("const tl=gsap.timeline"):]

# --- часть А: таймлайн = время ролика (0–154 с)
A = parse(script(f"{ROOT}/index.html"))
A.append((0.32, "whoosh", "intro fly-in"))
A.append((36.08, "hit", "#g_t КЕТТІК"))   # КЕТТІК! раскрывается expo.out, не power4.in
# --- часть Б: время внутри ролика → время на таймлайне по moments.json
M = json.load(open(f"{ROOT}/partB/moments.json"))
jsB = script(f"{ROOT}/partB/index.html")
def b2tl(t):
    f = t * 30
    for m in M:
        if m["src_in"] - 1 <= f < m["src_out"] + 1: return (f - m["src_in"] + m["rec"]) / 30
    return None
B = [e for e in parse(jsB, b2tl) if e[0] is not None]
for m in M:   # вход панели из глубины (expo.out — пик скорости в начале) и мягкий уход
    a, b = m["rec"] / 30, (m["rec"] + m["frames"]) / 30
    B.append((a + .09, "whoosh", m["id"] + " in"))
    B.append((b - .12, "whsoft", m["id"] + " out"))

ev = sorted(A + B)
# не душим голос: одинаковые звуки ближе 60 мс склеиваем, поп рядом (±50 мс) с ударом убираем
clean = []
for t, k, sel in ev:
    if clean and k == clean[-1][1] and t - clean[-1][0] < .06: continue
    clean.append((t, k, sel))
hits = [t for t, k, _ in clean if k == "hit"]
clean = [(t, k, s) for t, k, s in clean if not (k in ("pop", "popsoft") and any(abs(t - h) < .05 for h in hits))]

DUR = max(t for t, _, _ in clean) + 4.0
buf = np.zeros((int(DUR * SR), 2), np.float32)
wh_i = 0
for t, k, sel in clean:
    if k == "whoosh":
        smp = S["wh1" if wh_i % 2 == 0 else "wh2"]; wh_i += 1; start = t - smp["apex"] / SR
    elif k == "whsoft":
        smp = S["whsoft"]; start = t - smp["apex"] / SR
    elif k == "popsoft":
        smp = S["pop"]; start = t
    else:
        smp = S[k]; start = t
    g = 10 ** ((LVL[k] + rng.uniform(-1, 1)) / 20)
    pan = 0.25 if sel.startswith("#b") or sel.startswith("b") else 0.0
    lr = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * np.sqrt(2)
    i0 = int(round(start * SR)); x = smp["x"] * g * lr
    if i0 < 0: x = x[-i0:]; i0 = 0
    buf[i0:i0 + len(x)] += x[:len(buf) - i0]

pk = np.abs(buf).max()
if pk > 10 ** (-6 / 20): buf *= 10 ** (-6 / 20) / pk     # предохранитель: пики суммы не выше −6 dBFS
sf.write(OUT, buf, SR, subtype="PCM_24")
json.dump([dict(t=round(t, 3), kind=k, src=s) for t, k, s in clean], open(CUES, "w"), ensure_ascii=False, indent=0)
from collections import Counter
print("events", len(clean), dict(Counter(k for _, k, _ in clean)), "dur", round(DUR, 1), "peak dBFS", round(20 * np.log10(np.abs(buf).max()), 1))
print("A:", sum(1 for t, _, _ in clean if t < 154), "B:", sum(1 for t, _, _ in clean if t >= 154))
