#!/usr/bin/env bash
# 把 Winnie 的 AI 影片做成標誌短片：縮成 320px、背景色對齊頁面 --c-bg、去掉聲音，
# 結尾用淡入淡出接回開頭，做成無縫循環。
# 用法：tools/icons/make-logo-video.sh 原片.mp4 v2 [結尾秒=14.0] [接縫秒=0.75] [原片背景 r,g,b=247,239,228]
set -euo pipefail
SRC=$1; VER=$2; T=${3:-14.0}; F=${4:-0.75}; BG=${5:-247,239,228}
IFS=, read -r R G B <<<"$BG"
OUT=apps/web/brand/winnie/art
OFF=$(python3 -c "print($T-2*$F)")
FC="[0:v]scale=320:320:flags=lanczos,lutrgb=r='clip(val*248/$R,0,255)':g='clip(val*243/$G,0,255)':b='clip(val*232/$B,0,255)',split[x][y];[x]trim=$F:$T,setpts=PTS-STARTPTS[a];[y]trim=0:$F,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=$F:offset=$OFF,format=yuv420p[o]"
ffmpeg -v error -y -i "$SRC" -an -filter_complex "$FC" -map "[o]" -c:v libvpx-vp9 -b:v 0 -crf 42 -row-mt 1 "$OUT/logo-$VER.webm"
ffmpeg -v error -y -i "$SRC" -an -filter_complex "$FC" -map "[o]" -c:v libx264 -profile:v main -crf 30 -preset slow -movflags +faststart "$OUT/logo-$VER.mp4"
ffmpeg -v error -y -i "$OUT/logo-$VER.mp4" -frames:v 1 -c:v libwebp -quality 82 "$OUT/logo-$VER.webp"
ls -la "$OUT"/logo-"$VER".*
