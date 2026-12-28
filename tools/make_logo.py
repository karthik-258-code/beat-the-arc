"""Draws the logo: the word "Arc" bent into an arc, with the ball flying over it to the star.

Run: python tools/make_logo.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-900-italic.woff2'
OUT = ROOT / 'src/assets/art'
W, H = 1600, 1200
INK = (20, 17, 15)


def word(text, size, spacing):
    """White letters on black, cut to size."""
    font = ImageFont.truetype(str(FONT), size)
    mask = Image.new('L', (W * 2, size * 2))
    draw, x = ImageDraw.Draw(mask), size // 2
    for letter in text:
        draw.text((x, size // 3), letter, 255, font=font)
        x += int(font.getlength(letter)) + spacing
    return mask.crop(mask.getbbox())


def bend(mask, rise):
    """Stretches each column so the tops follow an arc and the feet stay on a line."""
    a = np.asarray(mask, dtype=np.float32)
    h, w = a.shape
    out = np.zeros((h + rise, w), np.float32)
    rows = np.arange(h + rise)
    for x in range(w):
        t = 2 * x / (w - 1) - 1
        tall = h + rise * (1 - t * t)
        source = h - (h + rise - rows) * h / tall
        out[:, x] = np.interp(source, np.arange(h), a[:, x], left=0, right=0)
    return Image.fromarray(out.astype(np.uint8))


def grow(mask, r):
    """A round border of r pixels."""
    a = mask.filter(ImageFilter.GaussianBlur(r / 2.2))
    a = ImageChops.lighter(a.point(lambda v: 255 if v > 6 else 0), mask)
    return a.filter(ImageFilter.GaussianBlur(1.4))


def shade(size, stops):
    """Colors from top to bottom."""
    at = np.linspace(0, 1, size[1])
    rgb = np.stack([np.interp(at, [s[0] for s in stops], [s[1][i] for s in stops]) for i in range(3)], 1)
    return Image.fromarray(np.repeat(rgb[:, None], size[0], 1).astype(np.uint8))


def place(canvas, mask, xy, fill):
    layer = fill if isinstance(fill, Image.Image) else Image.new('RGB', mask.size, fill)
    canvas.paste(layer, xy, mask)


def letters(canvas, mask, xy, stops, side, border, deep):
    """Gradient letters with a colored side, a dark border and a line of light on top."""
    pad = border + deep + 10
    big = Image.new('L', (mask.width + pad * 2, mask.height + pad * 2))
    big.paste(mask, (pad, pad))
    x, y = xy[0] - pad, xy[1] - pad
    edge = grow(big, border)
    for d in range(deep, -1, -2):
        place(canvas, edge, (x, y + d), INK)
    for d in range(deep, 0, -2):
        place(canvas, big, (x, y + d), side)
    place(canvas, big, (x, y), shade(big.size, stops))
    lower = Image.new('L', big.size)
    lower.paste(big, (0, 9))
    light = ImageChops.subtract(big, lower)
    place(canvas, light.point(lambda v: int(v * .85)), (x, y), (255, 255, 255))


def ball(r):
    """The red ball with its white band."""
    n = r * 2
    y, x = np.mgrid[0:n, 0:n]
    nx, ny = (x + .5 - r) / r, (y + .5 - r) / r
    d = np.hypot(nx, ny)
    nz = np.sqrt(np.clip(1 - d * d, 0, 1))
    across = nx * .5 + ny * .8 + nz * .33
    rgb = np.where((np.abs(across) < .26)[..., None], (244., 238., 226.), (222., 40., 30.))
    rgb[(np.abs(across) > .26) & (np.abs(across) < .31)] = (110, 14, 10)
    lit = np.clip(nx * -.45 + ny * -.62 + nz * .64, 0, 1)
    rgb = rgb * (.36 + .8 * lit)[..., None]
    shine = np.clip(nx * -.36 + ny * -.5 + nz * .79, 0, 1) ** 46
    rgb = rgb + (shine * 230)[..., None]
    alpha = np.clip((1 - d) * r, 0, 1) * 255
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8), 'RGBA')


def star(r):
    points = [(r + r * (1 if i % 2 == 0 else .5) * np.sin(i * np.pi / 5), r - r * (1 if i % 2 == 0 else .5) * np.cos(i * np.pi / 5)) for i in range(10)]
    mask = Image.new('L', (r * 2, r * 2))
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(np.clip((v - 100) * 5, 0, 255)))


def put_ball(canvas, at, r):
    x, y = at
    ImageDraw.Draw(canvas).ellipse((x - r - 15, y - r - 15, x + r + 15, y + r + 15), fill=INK)
    art = ball(r)
    canvas.paste(art, (x - r, y - r), art)


def logo():
    canvas = Image.new('RGB', (W, H))
    # Painted once on black and once on white, which gives exact see-through edges.
    pictures = []
    for back in ((0, 0, 0), (255, 255, 255)):
        canvas = Image.new('RGB', (W, H), back)
        draw_logo(canvas)
        pictures.append(np.asarray(canvas, dtype=np.float32))
    black, white = pictures
    alpha = 1 - (white - black).mean(2) / 255
    rgb = black / np.maximum(alpha, 1e-3)[..., None]
    art = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')
    return art.crop(art.getbbox())


def draw_logo(canvas):
    arc = bend(word('ARC', 560, 14), 190)
    arc_at = ((W - arc.width) // 2 + 10, 1040 - arc.height)
    # The flight: dashes from the first letter, over the word, to the star.
    left, right, foot, top = 150, 1440, 800, 95
    fly = lambda t: (left + (right - left) * t, foot - 4 * (foot - top) * t * (1 - t))
    draw = ImageDraw.Draw(canvas)
    for width, color in ((46, INK), (24, (255, 255, 255))):
        for t in np.arange(.03, .93, .058):
            # Not under the small words or the ball.
            if .12 < t < .24 or .56 < t < .76:
                continue
            for x, y in (fly(t + s) for s in np.linspace(0, .03, 40)):
                draw.ellipse((x - width / 2, y - width / 2, x + width / 2, y + width / 2), fill=color)
    letters(canvas, arc, arc_at, [(0, (255, 250, 214)), (.42, (255, 214, 74)), (.62, (250, 160, 28)), (1, (226, 92, 20))], (134, 30, 14), 26, 46)
    small = word('BEAT THE', 190, 26)
    letters(canvas, small, (215, 300), [(0, (255, 255, 255)), (1, (206, 222, 236))], (52, 84, 128), 17, 20)
    s = star(125)
    letters(canvas, s, (right - 135, foot - 150), [(0, (255, 246, 190)), (.5, (250, 190, 50)), (1, (206, 120, 14))], (124, 66, 8), 18, 18)
    x, y = fly(.66)
    put_ball(canvas, (int(x), int(y)), 118)


def icon():
    """The ball alone on its arc, for the browser tab."""
    n = 512
    canvas = Image.new('RGBA', (n, n))
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((0, 0, n - 1, n - 1), 110, fill=(38, 96, 168, 255))
    for width, color in ((62, INK), (34, (255, 214, 74))):
        draw.arc((50, 150, 462, 790), 196, 344, fill=color + (255,), width=width)
    put_ball(canvas, (256, 208), 128)
    return canvas


if __name__ == '__main__':
    art = logo()
    art.resize((1100, round(art.height * 1100 / art.width)), Image.LANCZOS).save(OUT / 'logo.webp', quality=90, method=6)
    (ROOT / 'docs').mkdir(exist_ok=True)
    art.save(ROOT / 'docs/logo.png', optimize=True)
    icon().resize((128, 128), Image.LANCZOS).save(OUT / 'icon.png', optimize=True)
    print('logo', art.size)
