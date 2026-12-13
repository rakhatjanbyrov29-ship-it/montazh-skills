# Берёт звуки из папки пользователя, режет тишину, нормализует пик, кладёт в a/sfx/<имя>.wav (моно 48 кГц)
import subprocess, os, json, sys
Z = r"C:\Users\nur_s\Desktop\МОНТАЖ\ЗВУКИ"
P = Z + r"\Саунд Пак"
MAP = {
    "w_soft": (r"\SFX\23 Essential Whoosh 23.mp3", 1.2),
    "w_mid": (P + r"\Whooshes\WHOOSH 12.wav", 1.6),
    "w_air": (r"\SFX\76 Whoosh 6.mp3", 1.6),
    "w_deep": (r"\SFX\36 Undertone Whoosh 11.mp3", 2.2),
    "w_big": (P + r"\Whooshes\WHOOSH 9.wav", 2.0),
    "trans": (P + r"\Transitions\TRANSITION 6.wav", 2.0),
    "trans2": (P + r"\Transitions\TRANSITION 1.wav", 2.2),
    "hit": (P + r"\Hits\HIT 7.wav", 3.0),
    "hit_big": (P + r"\Hits\HIT 1.wav", 3.5),
    "riser_s": (r"\Riser 3.mp3", 3.0),
    "riser_l": (P + r"\Risers\RISER 4.wav", 3.5),
    "dig1": (P + r"\Digital_Analog\DIGITAL ANALOG 11.wav", 1.2),
    "dig2": (P + r"\Digital_Analog\DIGITAL ANALOG 14.wav", 1.2),
    "dig3": (P + r"\Digital_Analog\DIGITAL ANALOG 2.wav", 1.2),
    "data": (r"\РОБОТИЗ ЗВУК\Data 2.wav", 1.5),
    "typing": (r"\3 Ввод текста 3 @nmntzh_1.mp3", 3.0),
    "tick": (r"\SFX\звук шестеренки 1.mp3", 0.4),
    "tick2": (r"\SFX\звук шестеренки 4.mp3", 0.8),
    "cash": (r"\kassa.mp3", 2.0),
    "paper": (r"\SFX\Paper.wav", 1.5),
    "radar": (r"\SFX\Radar.mp3", 1.0),
    "cam": (r"\ЗВУК КАМЕРЫ\Camera 3.mp3", 1.0),
    "crunch": (r"\SFX\Crunch 2.mp3", 0.6),
    "clock": (r"\SFX\Clock.wav", 2.5),
}
os.makedirs("a/sfx", exist_ok=True)
info = {}
for name, (src, maxd) in MAP.items():
    p = src if src.startswith("C:") else Z + src
    out = f"a/sfx/{name}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", p, "-af",
                    f"silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:{maxd},afade=t=out:st={maxd - 0.25}:d=0.25,dynaudnorm=f=150:g=5:p=0.9:m=4,volume=0.9",
                    "-ac", "1", "-ar", "48000", out], check=True)
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True)
    info[name] = round(float(r.stdout.strip()), 2)
print(json.dumps(info, ensure_ascii=False))
