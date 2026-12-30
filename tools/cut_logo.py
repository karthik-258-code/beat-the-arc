"""Turns the generated logo and background into the files the game uses.

The logo comes on plain green, which is cut away here. The two pictures themselves are not in the
project: docs/superpowers/specs has the models and prompts that made them.

Needs numpy and pillow. Run: python tools/cut_logo.py <logo.png> <background.png>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/assets/art'
LOGO_WIDTH = 1400
COVER_WIDTH = 1920


def cut(path):
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # How much greener than anything in the logo a pixel is. Edges are partly green, so they become partly clear.
    green = g - np.maximum(r, b)
    alpha = np.clip(1 - (green - 12) / 150, 0, 1)
    # Takes the green light out of what stays.
    rgb[..., 1] = np.minimum(g, np.maximum(r, b))
    high, wide = alpha.shape
    # Only empty green is down here, right of the last letter.
    alpha[int(high * .77):, int(wide * .892):] = 0
    alpha[alpha < .06] = 0
    art = Image.fromarray(np.dstack([rgb, alpha * 255]).astype('uint8'), 'RGBA')
    rows, columns = np.where(alpha > .5)
    edge = 6
    return art.crop((columns.min() - edge, rows.min() - edge, columns.max() + edge, rows.max() + edge))


if __name__ == '__main__':
    logo = cut(sys.argv[1])
    size = (LOGO_WIDTH, round(logo.height * LOGO_WIDTH / logo.width))
    logo = logo.resize(size, Image.LANCZOS)
    logo.save(OUT / 'logo.webp', quality=90, method=6)
    logo.save(ROOT / 'docs/logo.png', optimize=True)
    cover = Image.open(sys.argv[2]).convert('RGB')
    cover.resize((COVER_WIDTH, round(cover.height * COVER_WIDTH / cover.width)), Image.LANCZOS).save(OUT / 'cover.webp', quality=86, method=6)
    print('logo', size)
