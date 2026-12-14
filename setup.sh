#!/bin/bash
# Скрипт установки для облачного окружения Claude Code.
# Целиком вставь его в поле «Setup script» окружения на claude.ai/code.
set -e

export DEBIAN_FRONTEND=noninteractive
SUDO=""; [ "$(id -u)" != "0" ] && SUDO="sudo"

# 1. ffmpeg, шрифты, утилиты
$SUDO apt-get update -y
$SUDO apt-get install -y ffmpeg wget unzip fonts-dejavu fonts-liberation

# 1б. Свои шрифты из папки fonts/ репозитория (Montserrat Thin, Neutral Face, NotepadFont, Noto Serif Display, Nyght Serif)
for d in montazh-skills/fonts fonts "$(dirname "$0")/fonts"; do
  if [ -d "$d" ]; then
    $SUDO mkdir -p /usr/local/share/fonts/custom
    $SUDO cp "$d"/*.ttf "$d"/*.otf /usr/local/share/fonts/custom/ 2>/dev/null || true
    $SUDO fc-cache -f >/dev/null && echo "Шрифты установлены из $d"
    break
  fi
done

# 2. Google Chrome — все скиллы ищут его по пути /usr/bin/google-chrome
if [ ! -x /usr/bin/google-chrome ]; then
  wget -q -O /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
    && $SUDO apt-get install -y /tmp/chrome.deb \
    || { $SUDO apt-get install -y chromium || $SUDO apt-get install -y chromium-browser; \
         $SUDO ln -sf "$(command -v chromium || command -v chromium-browser)" /usr/bin/google-chrome; }
fi

# 3. Python-пакеты: распознавание речи, лицо, картинки, скачивание с Google Drive
PIP_PKGS="faster-whisper numpy soundfile pillow opencv-python-headless mediapipe sherpa-onnx gdown"
python3 -m pip install -q $PIP_PKGS || python3 -m pip install -q --break-system-packages $PIP_PKGS

# 4. Node.js — нужен 20+
node -v || true

# 5. Свежие скиллы Нурсерика — каждый раз последняя версия.
#    Новые скиллы приходят сами, «Sync fork» не нужен.
mkdir -p "$HOME/.claude/skills"
rm -rf /tmp/proxima-skills
if git clone -q --depth 1 https://github.com/nurserikkoptileuov1-lang/montazh-skills /tmp/proxima-skills; then
  cp -r /tmp/proxima-skills/.claude/skills/. "$HOME/.claude/skills/"
  rm -rf /tmp/proxima-skills
  echo "Скиллы обновлены: $(ls "$HOME/.claude/skills" | wc -l) шт."
else
  echo "Не удалось скачать свежие скиллы — работаю с теми, что в папке"
fi

ffmpeg -version | head -1
/usr/bin/google-chrome --version || true
echo "Окружение для монтажа готово"
