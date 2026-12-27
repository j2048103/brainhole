#!/usr/bin/env python3
"""把截圖轉成說明頁用的 webp：寬圖 → 1200 寬，手機圖 → 640 寬。
用法：python3 tools/shots/to-help.py <截圖.png> <名稱> [--phone]"""
import sys
from PIL import Image

src, name = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
w = 640 if '--phone' in sys.argv else 1200
im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
out = f'apps/web/brand/winnie/public/help/{name}.webp'
im.save(out, 'WEBP', quality=82, method=6)
print(out, im.size)
