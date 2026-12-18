#!/usr/bin/env bash
# Пакетная обработка: bash batch.sh logo1.png logo2.png ...  -> отдельный MP4 на каждый логотип
T="$(cd "$(dirname "$0")" && pwd)"
for L in "$@"; do bash "$T/make_logo_video.sh" "$L" || echo "ОШИБКА: $L"; done
echo "ПАКЕТ ГОТОВ"
