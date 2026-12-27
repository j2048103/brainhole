#!/usr/bin/env python3
"""
從 Winnie 用 AI 生的原圖產生她的網站（irs.winnie.tw）用的圖；分享版的中性圖是 make-kit-art.py。
用法：python3 tools/icons/make-art.py v4
- 圖示（favicon、桌面圖示）依 PWA 規則用新檔名 -v4、-v5…，再改 apps/web/brand/winnie/site.json 的 icon。
- 插圖（吉祥物、等待畫面、首頁裝飾）放 apps/web/brand/winnie/art/ 與 src/assets/art/，由 Vite 自動加上雜湊檔名。
"""
import sys
from pathlib import Path
from PIL import Image

V = sys.argv[1] if len(sys.argv) > 1 else 'v4'
ART = Path('tools/icons/art')
WIN = Path('apps/web/brand/winnie/source')  # Winnie 的頭像原圖（保留所有權利）
PUB = Path('apps/web/brand/winnie/public')
SRC = Path('apps/web/brand/winnie/art')
DECO = Path('apps/web/src/assets/art')
SRC.mkdir(parents=True, exist_ok=True)
PAPER = (249, 241, 231, 255)  # 跟 app-icon 原圖底色一致


def trim(im, pad=0):
    """依透明度裁掉空白，四周留 pad px。"""
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    x0, y0, x1, y1 = box
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def square(im, fill=(0, 0, 0, 0)):
    s = max(im.size)
    out = Image.new('RGBA', (s, s), fill)
    out.alpha_composite(im, ((s - im.width) // 2, (s - im.height) // 2))
    return out


def fit_w(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


mascot = trim(Image.open(WIN / 'mascot.png').convert('RGBA'), 6)
app = Image.open(WIN / 'app-icon.png').convert('RGBA')

# 吉祥物（頁首、首頁、講師空白頁）：正方形 384px（頁面最大顯示約 140px，2–3 倍清晰度）
square(mascot).resize((384, 384), Image.LANCZOS).save(SRC / 'mascot.webp', quality=88, method=6)

# 等待畫面插圖（學員等講師開始、投影等待）
fit_w(trim(Image.open(WIN / 'waiting.png').convert('RGBA'), 6), 720).save(SRC / 'waiting.webp', quality=86, method=6)

# 首頁裝飾：從原圖切出每個小物件
deco = Image.open(ART / 'deco.png').convert('RGBA')
boxes = {
    'note-yellow': (40, 60, 330, 330),
    'note-peach': (1240, 630, 1540, 890),
    'pencil': (70, 730, 350, 905),
    'clip': (1350, 200, 1510, 380),
    'tape': (870, 790, 1100, 930),
    'star': (1255, 60, 1365, 165),
}
for name, b in boxes.items():
    piece = trim(deco.crop(b), 2)
    fit_w(piece, min(piece.width, 220)).save(DECO / f'deco-{name}.webp', quality=86, method=6)

# 桌面圖示（滿版）：去背吉祥物放大，頭髮幾乎碰到左右邊，燈泡貼近上緣，衣服超出下緣被切掉。
# iOS／Android 會自己切圓角，四角只會切到底色。
def full_bleed(size, height_ratio, top_ratio):
    S = 1024
    out = Image.new('RGBA', (S, S), PAPER)
    h = round(S * height_ratio)
    im = fit_w(mascot, round(mascot.width * h / mascot.height))
    out.alpha_composite(im, ((S - im.width) // 2, round(S * top_ratio)))
    return out.resize((size, size), Image.LANCZOS).convert('RGB')


for size, name in [(192, f'icon-192-{V}.png'), (512, f'icon-512-{V}.png'), (180, f'apple-touch-icon-{V}.png')]:
    full_bleed(size, 1.1, 0.015).save(PUB / name, optimize=True)

# Android 可裁切圖示：重點（臉）要在中間 80% 的安全圓內，頭髮外緣與燈泡可以被圓形遮罩切一點
full_bleed(512, 1.02, 0.06).save(PUB / f'icon-maskable-512-{V}.png', optimize=True)

# 瀏覽器分頁小圖示：小尺寸只看得到頭，用去背吉祥物放大填滿
fav = square(mascot)
fav.resize((32, 32), Image.LANCZOS).save(PUB / f'favicon-32-{V}.png', optimize=True)
fav.resize((256, 256), Image.LANCZOS).save(PUB / f'favicon-{V}.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('done', V)
