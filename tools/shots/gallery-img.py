#!/usr/bin/env python3
"""作品牆截圖用的示範照片：軟木板上貼便利貼的「小組海報」。
用法：python3 tools/shots/gallery-img.py <輸出資料夾> [--zh]（英文字；--zh 中文字）
產生 full0..6.jpg（1600 寬）、thumb0..6.jpg（480 寬）、w7.jpg（學員要上傳的那張）。"""
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else 'reports/help-en-img'
os.makedirs(OUT, exist_ok=True)
ZH = '--zh' in sys.argv
FONT = (
    '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc' if ZH else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
)
font = lambda n: ImageFont.truetype(FONT, n) if os.path.exists(FONT) else ImageFont.load_default()
NOTES = ['#fff176', '#ffab91', '#a5d6a7', '#90caf9', '#f48fb1', '#ce93d8']
TOPICS = [
    ('Class rules', ['Be kind', 'Listen', 'On time', 'Help out', 'Try again']),
    ('Little Prince', ['Rose', 'Fox', 'Planets', 'Friendship', 'Stars']),
    ('Secret spots', ['Library', 'Garden', 'Rooftop', 'Pond', 'Gym']),
    ('Bean sprouts', ['Day 1', 'Day 3', 'Day 5', 'Water', 'Light']),
    ('Fractions', ['Same base', 'Add tops', 'Simplify', 'Check', 'Draw it']),
    ('Our team', ['Plan', 'Share', 'Vote', 'Build', 'Present']),
    ('Old street', ['Temple', 'Tea shop', 'Market', 'Bridge', 'Grandma']),
    ('Today I learned', ['Teamwork', 'Listening', 'Sharing', 'Asking', 'Kindness']),
]
if ZH:
    TOPICS = [
        ('班級公約', ['友善', '傾聽', '準時', '互相幫忙', '再試一次']),
        ('小王子', ['玫瑰', '狐狸', '星球', '友情', '星星']),
        ('祕密基地', ['圖書館', '小花園', '頂樓', '池塘', '體育館']),
        ('綠豆觀察', ['第一天', '第三天', '第五天', '澆水', '陽光']),
        ('分數加法', ['先通分', '分子相加', '約分', '檢查', '畫圖']),
        ('我們這組', ['計畫', '分享', '投票', '動手做', '發表']),
        ('老街故事', ['廟口', '茶行', '市場', '老橋', '阿嬤']),
        ('今天學到', ['合作', '傾聽', '分享', '提問', '善意']),
    ]


def poster(k):
    rnd = random.Random(k)
    W, H = 1600, 1200
    im = Image.new('RGB', (W, H), '#f3efe6')
    d = ImageDraw.Draw(im)
    # 木框與軟木板
    d.rectangle([60, 60, W - 60, H - 60], fill='#8a5a3b')
    d.rectangle([110, 110, W - 110, H - 110], fill='#f7f3ea')
    title, words = TOPICS[k]
    d.text((W // 2, 210), title, fill='#3b2a20', font=font(78), anchor='mm')
    cx, cy = W // 2, H // 2 + 60
    d.ellipse([cx - 170, cy - 80, cx + 170, cy + 80], outline='#c0392b', width=8, fill='#fffaf0')
    d.text((cx, cy), title.split()[0], fill='#c0392b', font=font(52), anchor='mm')
    spots = [(-470, -170), (430, -190), (-500, 210), (470, 220), (0, 330)]
    for i, (w, (dx, dy)) in enumerate(zip(words, spots)):
        x, y = cx + dx + rnd.randint(-20, 20), cy + dy + rnd.randint(-15, 15)
        d.line([cx, cy, x, y], fill='#9b8b7a', width=5)
        c = NOTES[(i + k) % len(NOTES)]
        d.rectangle([x - 150, y - 80, x + 150, y + 80], fill=c, outline='#00000022')
        d.text((x, y), w, fill='#33302b', font=font(46), anchor='mm')
    return im


for k in range(8):
    im = poster(k)
    if k == 7:
        im.save(f'{OUT}/w7.jpg', quality=85)
        continue
    im.save(f'{OUT}/full{k}.jpg', quality=85)
    t = im.resize((480, 360), Image.LANCZOS)
    t.save(f'{OUT}/thumb{k}.jpg', quality=80)
print('ok', OUT)
