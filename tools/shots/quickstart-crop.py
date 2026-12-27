#!/usr/bin/env python3
"""「講師快速上手」：把 quickstart.mjs 的截圖裁切、拼成 4:3 的步驟圖 → qs-*.webp
用法：python3 tools/shots/quickstart-crop.py <截圖資料夾> [--en] [--out=資料夾]"""
import json
import sys
from PIL import Image, ImageDraw, ImageFilter

SRC = sys.argv[1]
W, H = 1200, 900
DESK = 2  # 桌機截圖 deviceScaleFactor
STAGE = 1.5
EN = '--en' in sys.argv
WIN = 'apps/web/brand/winnie/public/help'
OUT = opt if (opt := next((a[6:] for a in sys.argv if a.startswith('--out=')), '')) else (WIN + '/en' if EN else WIN)
# 框起來的按鈕位置（quickstart.mjs 寫的），裁切跟著按鈕走，頁首高度改了也不會偏
BOX = json.load(open(f'{SRC}/meta.json'))


def load(name):
    return Image.open(f'{SRC}/{name}.png').convert('RGB')


def crop(name, x, y, w, h, k=DESK):
    im = load(name)
    y = min(y, im.height / k - h)  # 不超出畫面下緣
    return im.crop((round(x * k), round(y * k), round((x + w) * k), round((y + h) * k)))


def fit(im, w=None, h=None):
    if w and not h:
        h = round(im.height * w / im.width)
    if h and not w:
        w = round(im.width * h / im.height)
    return im.resize((w, h), Image.LANCZOS)


def bg_of(name):
    return load(name).getpixel((4, 4))


def paste_card(canvas, im, x, y, radius=22, border=(220, 208, 186), shadow=True):
    """貼上一張有圓角、細框、陰影的小圖（像疊在上面的卡片）"""
    w, h = im.size
    if shadow:
        sh = Image.new('L', (w + 60, h + 60), 0)
        ImageDraw.Draw(sh).rounded_rectangle((30, 36, 30 + w, 36 + h), radius, fill=110)
        sh = sh.filter(ImageFilter.GaussianBlur(14))
        canvas.paste((60, 45, 30), (x - 30, y - 30), sh)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius, fill=255)
    canvas.paste(im, (x, y), mask)
    ImageDraw.Draw(canvas).rounded_rectangle((x, y, x + w - 1, y + h - 1), radius, outline=border, width=3)


def phone(name, h):
    """手機截圖加一圈深色外框"""
    im = fit(load(name), h=h - 24)
    w = im.width + 24
    frame = Image.new('RGB', (w, h), (40, 36, 34))
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), 30, fill=255)
    frame.paste(im, (12, 12), mask)
    return frame


def save(im, n):
    path = f'{OUT}/qs-{n}.webp'
    im.save(path, 'WEBP', quality=84, method=6)
    print(path, im.size)


def canvas(color):
    return Image.new('RGB', (W, H), color)


bg = bg_of('1-login')

# 1 登入（通行碼版的卡片比較高，框往上多留一點）
up = 232 if BOX['1-login'].get('key') else 150
save(fit(crop('1-login', 458, BOX['1-login']['y'] - up, 524, 393), W, H), 1)

# 2 建立場次
save(fit(crop('2-create', 236, BOX['2-create']['y'] + 60 + 14 - 745, 993, 745), W, H), 2)

# 3 新增活動：選單為主，左上角疊「按新增活動」
c = canvas(bg)
c.paste(fit(crop('3-picker', 260, 60, 920, 690), W, H), (0, 0))
ins = fit(crop('3-agenda', 0, BOX['3-agenda']['y'] - 15, 316, 120), w=440)
paste_card(c, ins, 28, H - ins.height - 28)
save(c, 3)

# 4 投影＋學員掃 QR：舞台畫面為主，左下疊「投影」按鈕，右下疊學員手機
c = canvas(bg)
stage = load('4-stage')
c.paste(fit(stage, w=W), (0, 0))
pb = BOX['4-present']
pw = max(132, pb['width'] + 24)  # 英文的「Present」按鈕比較寬
ins = fit(crop('4-present', pb['x'] + pb['width'] / 2 - pw / 2, pb['y'] - 10, pw, 125), w=round(250 * pw / 132))
paste_card(c, ins, 28, H - ins.height - 28)
ph = phone('4-join', 500)
paste_card(c, ph, W - ph.width - 24, H - ph.height - 24, radius=34, border=(40, 36, 34))
save(c, 4)

# 5 開放活動：控制台為主，右邊疊學員手機
c = canvas(bg)
c.paste(fit(crop('5-go', 300, BOX['5-go']['y'] - 128, 640, 480), W, H), (0, 0))
paste_card(c, phone('5-phone', 600), W - 330, H - 640, radius=34, border=(40, 36, 34))
save(c, 5)

# 6 結束研習的視窗
c = canvas(bg)
# 視窗有四個步驟，整個框進來
c.paste(fit(crop('6-dialog', 150, 20, 1147, 860), W, H), (0, 0))
save(c, 6)
