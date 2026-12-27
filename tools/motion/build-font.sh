#!/bin/sh
# 改了網站上的字之後重跑：把思源黑體（OFL 授權）只留用到的字。
# 用法：sh tools/motion/build-font.sh <NotoSansTC[wght].ttf>（需要 pip install fonttools brotli）
set -e
FONT=$(realpath "$1")
cd "$(dirname "$0")/../../apps/web/brand/winnie/public/motion"
cat index.html ./*.js manifest.webmanifest > /tmp/guide-chars.txt
printf '0123456789:%%ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' >> /tmp/guide-chars.txt
pyftsubset "$FONT" --text-file=/tmp/guide-chars.txt --flavor=woff2 --layout-features='kern' --output-file=fonts/guide-tc-v1.woff2
