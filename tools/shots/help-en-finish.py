#!/usr/bin/env python3
"""把 help-en.mjs 拍的 PNG 裁切、拼圖，轉成 public/help/en/*.webp（寬圖 1200 寬、手機 640 寬）。
用法：python3 tools/shots/help-en-finish.py <help-en.mjs 的輸出資料夾> [網頁圖要放的資料夾]"""
import os
import sys

from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'reports/help-en'
DST = sys.argv[2] if len(sys.argv) > 2 else 'apps/web/brand/winnie/public/help/en'
os.makedirs(DST, exist_ok=True)
PHONE = {
    'join', 'phone-poll', 'phone-pulse', 'tool-wall-phone', 'tool-groups-phone', 'tool-flow-phone',
    'tool-cert-phone', 'tool-res-phone', 'tool-review-phone', 'tool-gallery-phone', 'tool-gallery-link',
}
WIDE = [
    'console', 'stage-wait', 'stage-poll', 'report', 'stage-bigqr', 'stage-pick',
    'act-wordcloud', 'act-opentext', 'act-scale', 'act-qa', 'act-board', 'act-ranking', 'act-quadrant', 'act-quiz',
    'tool-wall-spot', 'tool-groups-stage', 'tool-flow-stage', 'tool-cert', 'tool-res', 'tool-res-edit',
    'tool-res-stage', 'tool-gallery-stage',
]
BG = (237, 229, 214)


def save(im, name, phone=False):
    w = 640 if phone else 1200
    im = im.convert('RGB')
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    out = f'{DST}/{name}.webp'
    im.save(out, 'WEBP', quality=82, method=6)
    print(out, im.size)


op = lambda n: Image.open(f'{SRC}/{n}.png')
for n in WIDE:
    save(op(n), n)
for n in PHONE:
    im = op(n)
    if n == 'tool-review-phone':  # 複習頁很長：只留上面一段
        im = im.crop((0, 0, im.width, min(im.height, 1780)))
    save(im, n, phone=True)
save(op('create-raw').crop((0, 0, 1440, 900)), 'create')
save(op('find-sessions-raw').crop((150, 130, 1130, 900)), 'find-sessions')
dm = op('demo-raw')
save(dm.crop((340 * 2, 325 * 2, 940 * 2, 775 * 2)), 'demo')
td = op('timer-dialog')
save(td.crop((280, 200, 1150, 1232)), 'tool-timer-settings')

# 六種倒數畫面拼成 3×2
styles = ['ring', 'hourglass', 'blocks', 'marble', 'city', 'flip']
W, H, gap = 1600, 900, 40
tw, th = (W - gap * 4) // 3, 0
tiles = []
for s in styles:
    im = op('timer-' + s).crop((100, 0, 1500, 900))
    th = round(im.height * tw / im.width)
    tiles.append(im.resize((tw, th), Image.LANCZOS))
sheet = Image.new('RGB', (W, gap * 3 + th * 2), BG)
for i, im in enumerate(tiles):
    sheet.paste(im, (gap + (i % 3) * (tw + gap), gap + (i // 3) * (th + gap)))
save(sheet, 'tool-timer-styles')
