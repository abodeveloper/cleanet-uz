#!/usr/bin/env python3
"""capture-screens.mjs olgan PNG'larni WebP'ga o'tkazadi (repo yengil bo'lsin).
Ishlatish: python3 -I scripts/screens-to-webp.py  (Pillow kerak)"""
import pathlib
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'assets' / 'screens'
for png in sorted(root.glob('*/*.png')):
    Image.open(png).convert('RGB').save(png.with_suffix('.webp'), 'WEBP', quality=90, method=6)
    png.unlink()
    print('✓', png.relative_to(root).with_suffix('.webp'))
