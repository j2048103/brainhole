#!/usr/bin/env bash
# 把 Winnie 的 AI 影片做成標誌短片：取前段、裁成正方形、來回播放成無縫循環，去掉聲音。
# 用法：tools/icons/make-logo-video.sh 原片.mov v1 [開始秒] [長度秒] [裁切 w:h:x:y]
set -euo pipefail
SRC=$1; VER=$2; SS=${3:-0}; LEN=${4:-0.96}; CROP=${5:-760:760:100:20}
OUT=apps/web/src/assets/art
FC="[0:v]trim=${SS}:$(python3 -c "print($SS+$LEN)"),setpts=PTS-STARTPTS,crop=${CROP},scale=320:320:flags=lanczos,split[a][b];[b]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1,setpts=PTS/0.8,fps=24[o]"
ffmpeg -v error -y -i "$SRC" -an -filter_complex "$FC" -map "[o]" -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 -pix_fmt yuv420p "$OUT/logo-$VER.webm"
ffmpeg -v error -y -i "$SRC" -an -filter_complex "$FC" -map "[o]" -c:v libx264 -profile:v baseline -crf 28 -pix_fmt yuv420p -movflags +faststart "$OUT/logo-$VER.mp4"
ffmpeg -v error -y -i "$OUT/logo-$VER.mp4" -frames:v 1 -c:v libwebp -quality 80 "$OUT/logo-$VER.webp"
ls -la "$OUT"/logo-"$VER".*
