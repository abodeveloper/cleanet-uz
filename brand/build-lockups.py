#!/usr/bin/env python3
"""
Logotip SVG'larini yasaydi: belgi + brend nomi.

Ikki nom varianti chiziladi (`BRANDS`) — belgi ikkalasida ham bir xil,
o'zgaradigani faqat yonidagi so'z.

Nomdagi harflar KONTURGA aylantiriladi — shrift o'rnatilmagan kompyuterda
(Figma, bosmaxona, Canva) matn boshqa shriftda chiqib qolmasligi uchun.

Talab: fonttools va uharfbuzz. Loyiha bog'liqliklari EMAS, shuning uchun
alohida venv'da o'rnatiladi:

    python3 -m venv /tmp/fontenv
    /tmp/fontenv/bin/pip install fonttools uharfbuzz
    /tmp/fontenv/bin/python brand/build-lockups.py

Shrift `mobile/node_modules/@expo-google-fonts/plus-jakarta-sans` dan olinadi
(mobil ilova baribir o'shani yuklaydi), ya'ni web va logotip bir xil shriftdan.

DIQQAT: Plus Jakarta Sans'da kirill harflari YO'Q. Shuning uchun ruscha shior
Manrope'da yoziladi (skript uni o'zi yuklab oladi). O'zbek KIRILI hozircha
yo'q: Manrope'da ham `қ` harfi mavjud emas, unga uchinchi shrift kerak.
"""

import os

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(
    ROOT, 'mobile/node_modules/@expo-google-fonts/plus-jakarta-sans')

# Plus Jakarta Sans'da KIRILL harflari YO'Q, shuning uchun ruscha shior
# boshqa shriftda yoziladi. Manrope tanlandi: OFL, kirilli to'liq va
# geometrik ko'rinishi Jakarta bilan bir oilada turadi.
MANROPE_URL = ('https://github.com/google/fonts/raw/main/ofl/manrope/'
               'Manrope%5Bwght%5D.ttf')
MANROPE_CACHE = os.path.join(
    os.environ.get('TMPDIR', '/tmp'), 'alouddin-manrope-500.ttf')


def manrope_medium():
    """Manrope'ni yuklab, 500 og'irligida statik nusxaga aylantiradi."""
    if not os.path.exists(MANROPE_CACHE):
        import urllib.request
        from fontTools.varLib import instancer
        raw = MANROPE_CACHE + '.var'
        print('Manrope yuklanmoqda...')
        urllib.request.urlretrieve(MANROPE_URL, raw)
        instancer.instantiateVariableFont(
            TTFont(raw), {'wght': 500}).save(MANROPE_CACHE)
        os.remove(raw)
    return MANROPE_CACHE


def jakarta(weight):
    return f'{FONTS}/{weight}/PlusJakartaSans_{weight}.ttf'


# Har til uchun shior va uning shrifti.
TAGLINES = {
    'uz': ('Gilam yuvish biznesini boshqarish', lambda: jakarta('500Medium')),
    'en': ('Carpet Cleaning Management', lambda: jakarta('500Medium')),
    'ru': ('Управление ковромоечным бизнесом', manrope_medium),
}

# Belgi — `alouddin-mark.svg` dagi path (tabiiy o'lchami 14.4 x 20).
MARK = ('M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4'
        'C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4Z'
        'M12 10.6L15.9 15.3L12 20L8.1 15.3Z')
MARK_W, MARK_H = 14.4, 20.0

# Interfeysdagi nisbatlar (`PlatformBrand.tsx`): 40px quti ichida 36.36px belgi,
# nom 16px, oraliq 11px. Logotipda hammasi 3 barobar kattalashtirilgan.
NAME_SIZE = 48.0
MARK_HEIGHT = NAME_SIZE * (36.36 / 16)      # 109.1
GAP = NAME_SIZE * (11 / 16)                 # 33
TRACKING = -0.05                            # tracking-tighter, em ulushida
TAGLINE_SIZE = NAME_SIZE * 0.75             # text-xs / text-base nisbati
TAGLINE_BASELINE_GAP = NAME_SIZE * 1.15

GREEN, INK, MUTED, WHITE = '#14d34b', '#002a30', '#4a6569', '#ffffff'

# Nom variantlari. BELGI ikkalasida ham bir xil — o'zgaradigani faqat yonidagi
# so'z, shuning uchun belgi fayllari `brand/` ildizida nomsiz turadi.
BRANDS = {'alouddin': 'Alouddin', 'cleanet': 'Cleanet'}


def shape(text, font_path, size):
    """Matnni konturga aylantiradi: (path_d, bbox) qaytaradi.

    HarfBuzz bilan «shaping» qilinadi, ya'ni kerning shriftda qanday
    yozilgan bo'lsa shunday qo'llanadi — qo'lda taxmin qilinmaydi.
    """
    path = font_path
    tt = TTFont(path)
    upem = tt['head'].unitsPerEm
    glyph_set = tt.getGlyphSet()
    order = tt.getGlyphOrder()

    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hb.Font(hb.Face(hb.Blob.from_file_path(path))), buf)

    k = size / upem
    track = TRACKING * size          # har harf oralig'iga qo'shiladi
    pen = SVGPathPen(glyph_set)
    bounds = BoundsPen(glyph_set)
    x = 0.0

    for i, (info, pos) in enumerate(zip(buf.glyph_infos, buf.glyph_positions)):
        name = order[info.codepoint]
        # (k, 0, 0, -k, dx, 0): font o'qi yuqoriga, SVG o'qi pastga qaraydi.
        m = (k, 0, 0, -k, x + pos.x_offset * k, -pos.y_offset * k)
        glyph_set[name].draw(TransformPen(pen, m))
        glyph_set[name].draw(TransformPen(bounds, m))
        x += pos.x_advance * k
        if i < len(buf.glyph_infos) - 1:
            x += track

    return pen.getCommands(), bounds.bounds


def mark_path(height, dx, dy):
    """Belgi pathini kerakli balandlikda va joyda qaytaradi."""
    s = height / MARK_H
    # Belgi 4.8..19.2 / 2.4..22.4 oralig'ida chizilgan — chap-yuqori
    # burchagi (dx, dy) ga tushishi uchun siljitamiz.
    tx = dx - 4.8 * s
    ty = dy - 2.4 * s
    return f'<path transform="translate({tx:.3f} {ty:.3f}) scale({s:.5f})" d="{MARK}"/>'


def svg(width, height, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" '
            f'viewBox="0 0 {width:.2f} {height:.2f}" '
            f'width="{width:.2f}" height="{height:.2f}">\n{body}\n</svg>\n')


def horizontal(name, lang, mark_color, name_color, tagline_color):
    """`lang` — shior tili ('uz'/'en'/'ru'), yoki None (shiorsiz).

    NOM tarjima qilinmaydi — u brend nomi, hamma tilda bir xil yoziladi.
    """
    name_d, name_bb = shape(name, jakarta('800ExtraBold'), NAME_SIZE)
    parts = [(name_d, name_bb, name_color, 0.0)]

    if lang:
        text, font = TAGLINES[lang]
        tag_d, tag_bb = shape(text, font(), TAGLINE_SIZE)
        parts.append((tag_d, tag_bb, tagline_color, TAGLINE_BASELINE_GAP))

    # Matn bloki: har bo'lakning o'z bazaviy chizig'i bor, ular bitta
    # koordinata tizimiga keltiriladi.
    top = min(bb[1] + dy for _, bb, _, dy in parts)
    bottom = max(bb[3] + dy for _, bb, _, dy in parts)
    text_w = max(bb[2] for _, bb, _, _ in parts)
    text_h = bottom - top

    mark_top = max(0.0, (text_h - MARK_HEIGHT) / 2)
    text_top = max(0.0, (MARK_HEIGHT - text_h) / 2)
    height = max(MARK_HEIGHT, text_h)
    text_x = MARK_W / MARK_H * MARK_HEIGHT + GAP

    body = [f'  <g fill="{mark_color}" fill-rule="evenodd">',
            '  ' + mark_path(MARK_HEIGHT, 0, mark_top), '  </g>']
    for d, bb, color, dy in parts:
        # Path'lar bazaviy chiziq y=0 bo'lgan holda chizilgan.
        oy = text_top - top + dy
        body.append(f'  <path fill="{color}" '
                    f'transform="translate({text_x:.3f} {oy:.3f})" d="{d}"/>')

    return svg(text_x + text_w, height, '\n'.join(body))


def stacked(name, mark_color, name_color):
    name_d, bb = shape(name, jakarta('800ExtraBold'), NAME_SIZE)
    text_w, text_h = bb[2], bb[3] - bb[1]
    mark_w = MARK_W / MARK_H * MARK_HEIGHT
    gap = NAME_SIZE * 0.5
    width = max(mark_w, text_w)
    height = MARK_HEIGHT + gap + text_h

    body = [f'  <g fill="{mark_color}" fill-rule="evenodd">',
            '  ' + mark_path(MARK_HEIGHT, (width - mark_w) / 2, 0),
            '  </g>',
            f'  <path fill="{name_color}" transform="translate('
            f'{(width - text_w) / 2:.3f} {MARK_HEIGHT + gap - bb[1]:.3f})" d="{name_d}"/>']
    return svg(width, height, '\n'.join(body))


def wordmark(name, color):
    d, bb = shape(name, jakarta('800ExtraBold'), NAME_SIZE)
    return svg(bb[2], bb[3] - bb[1],
               f'  <path fill="{color}" transform="translate(0 {-bb[1]:.3f})" d="{d}"/>')


def files_for(name):
    """Bitta brend nomi uchun barcha logotip fayllari."""
    out = {
        'wordmark': lambda: wordmark(name, 'currentColor'),
        'lockup': lambda: horizontal(name, None, GREEN, INK, MUTED),
        'lockup-inverse': lambda: horizontal(name, None, GREEN, WHITE, MUTED),
        'lockup-mono': lambda: horizontal(
            name, None, 'currentColor', 'currentColor', 'currentColor'),
        'stacked': lambda: stacked(name, GREEN, INK),
        'stacked-inverse': lambda: stacked(name, GREEN, WHITE),
    }
    for lang in TAGLINES:
        out[f'lockup-tagline-{lang}'] = (
            lambda l=lang: horizontal(name, l, GREEN, INK, MUTED))
        out[f'lockup-tagline-{lang}-inverse'] = (
            lambda l=lang: horizontal(name, l, GREEN, WHITE, '#8fb0b5'))
    return out


if __name__ == '__main__':
    for slug, display in BRANDS.items():
        out = os.path.join(ROOT, 'brand', slug)
        os.makedirs(out, exist_ok=True)
        for suffix, build in files_for(display).items():
            content = build()
            fname = f'{slug}-{suffix}.svg'
            with open(os.path.join(out, fname), 'w') as fh:
                fh.write(content)
            print(f'{len(content):>6} B  brand/{slug}/{fname}')
