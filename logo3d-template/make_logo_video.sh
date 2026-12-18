#!/usr/bin/env bash
# Универсальный шаблон: 3D-вращение логотипа 360° на фоне медленных волн.
# Использование:  bash make_logo_video.sh <logo.png|jpg> [имя]
# Меняется ТОЛЬКО логотип. Фон, свет, масштаб, скорость, камера, длительность и экспорт — фиксированы.
# Готовое видео: <папка шаблона>/../out/<имя>.mp4 (существующие файлы не перезаписываются).
set -euo pipefail
T="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$T")"
LOGO="$1"; NAME="${2:-$(basename "${LOGO%.*}")}"
NAME="$(echo "$NAME" | tr ' ' '-' )"
WORK="$ROOT/runs/$NAME-$(date +%s)"; mkdir -p "$WORK" "$ROOT/out" "$T/cache"
OUT="$ROOT/out/$NAME.mp4"; i=2; while [ -e "$OUT" ]; do OUT="$ROOT/out/$NAME-$i.mp4"; i=$((i+1)); done

echo "[1/4] подготовка логотипа"; python3 "$T/prep_logo.py" "$LOGO" "$WORK/prep"
BG="$T/cache/bg_loop_4k60.mp4"
if [ ! -s "$BG" ]; then echo "[2/4] фон (один раз)"; python3 "$T/background.py" "$BG"; else echo "[2/4] фон из кэша"; fi
echo "[3/4] 3D-рендер логотипа (Blender, 480 кадров)"
blender -b -t 2 -P "$T/logo_blender.py" -- "$WORK/prep" "$WORK/frames" 1 240 > "$WORK/blender1.log" 2>&1 &
P1=$!
blender -b -t 2 -P "$T/logo_blender.py" -- "$WORK/prep" "$WORK/frames" 241 480 > "$WORK/blender2.log" 2>&1 &
P2=$!
wait $P1; wait $P2
n=$(ls "$WORK/frames" | wc -l); [ "$n" -eq 480 ] || { echo "ошибка: кадров $n из 480"; exit 1; }
echo "[4/4] сборка MP4"
ffmpeg -y -loglevel error -i "$BG" -framerate 60 -start_number 1 -i "$WORK/frames/%04d.png" \
  -filter_complex "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p[v]" -map "[v]" -an -frames:v 480 \
  -c:v libx264 -profile:v high -level 5.2 -preset slow -crf 16 -r 60 -movflags +faststart "$OUT"
echo "ГОТОВО: $OUT"
