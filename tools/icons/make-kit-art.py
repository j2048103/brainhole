#!/usr/bin/env python3
"""
產生分享版（別人自架）預設的中性圖：便利貼＋燈泡，不含 Winnie 的頭像。
素材來自首頁裝飾（tools/icons/art/deco.png）與燈泡（tools/icons/art/bulb.png）。
用法：python3 tools/icons/make-kit-art.py
"""
from pathlib import Path
from PIL import Image

ART = Path('tools/icons/art')
OUT = Path('apps/web/brand/default/art')
PUB = Path('apps/web/brand/default/public')
PAPER = (249, 241, 231, 255)
OUT.mkdir(parents=True, exist_ok=True)
PUB.mkdir(parents=True, exist_ok=True)

deco = Image.open(ART / 'deco.png').convert('RGBA')
bulb = Image.open(ART / 'bulb.png').convert('RGBA')


def trim(im):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())


def piece(*box):
    return trim(deco.crop(box))


yellow, peach = piece(40, 60, 330, 330), piece(1240, 630, 1540, 890)
pencil, clip = piece(70, 730, 350, 905), piece(1350, 200, 1510, 380)
star, tape = piece(1255, 60, 1365, 165), piece(870, 790, 1100, 930)


def put(canvas, im, cx, cy, w, angle=0):
    im = im.resize((round(w), round(im.height * w / im.width)), Image.LANCZOS)
    if angle:
        im = im.rotate(angle, Image.BICUBIC, expand=True)
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def mark(size, k=1.0, bg=None):
    """桃色便利貼墊底、黃色便利貼在上、燈泡在中間；k 是內容佔畫面的比例"""
    S = 1024
    im = Image.new('RGBA', (S, S), bg or (0, 0, 0, 0))
    c = S / 2
    put(im, peach, c + 46 * k, c + 62 * k, 800 * k, -8)
    put(im, yellow, c - 20 * k, c + 6 * k, 850 * k, 4)
    put(im, bulb, c - 34 * k, c - 26 * k, 400 * k)
    return im.resize((size, size), Image.LANCZOS)


mark(384).save(OUT / 'logo.webp', quality=88, method=6)
mark(192, 0.86, PAPER).convert('RGB').save(PUB / 'icon-192-kit.png')
mark(512, 0.86, PAPER).convert('RGB').save(PUB / 'icon-512-kit.png')
mark(180, 0.86, PAPER).convert('RGB').save(PUB / 'apple-touch-icon-kit.png')
mark(512, 0.7, PAPER).convert('RGB').save(PUB / 'icon-maskable-512-kit.png')
mark(32, 1.08).save(PUB / 'favicon-32-kit.png')
mark(256, 1.08).save(PUB / 'favicon-kit.ico', sizes=[(16, 16), (32, 32), (48, 48)])

# 等待畫面：桌上的便利貼、鉛筆，燈泡亮著
w = Image.new('RGBA', (1080, 810), (0, 0, 0, 0))
put(w, peach, 760, 520, 430, 6)
put(w, yellow, 440, 480, 520, 2)
put(w, bulb, 425, 440, 210)
put(w, clip, 735, 330, 90, 10)
put(w, pencil, 560, 735, 420, 32)
put(w, star, 150, 250, 80)
put(w, star, 900, 210, 60, 20)
put(w, tape, 330, 268, 170, 4)
w = trim(w)
w.resize((720, round(w.height * 720 / w.width)), Image.LANCZOS).save(OUT / 'waiting.webp', quality=86, method=6)
