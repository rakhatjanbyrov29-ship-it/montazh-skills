import sys, json, wave, numpy as np
from faster_whisper import WhisperModel
w = wave.open(sys.argv[1], "rb")
x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
m = WhisperModel(sys.argv[3] if len(sys.argv) > 3 else "large-v3-turbo", device="cpu", compute_type="int8")
segs, _ = m.transcribe(x, language="kk", word_timestamps=True, beam_size=5, vad_filter=False)
words, lines = [], []
for s in segs:
    lines.append(f"[{s.start:6.2f}-{s.end:6.2f}] {s.text.strip()}")
    for ww in s.words or []:
        t = ww.word.strip()
        if t: words.append({"i": len(words), "w": t, "s": round(ww.start, 2), "e": round(ww.end, 2)})
json.dump({"words": words}, open(sys.argv[2] + ".json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
open(sys.argv[2] + ".txt", "w", encoding="utf-8").write("\n".join(lines))
print("ok", len(words))
