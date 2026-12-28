"""Paints every background but the grass hills, from layered ridges and brush dabs.

Run: uv run --with numpy --with pillow python tools/paint_places.py [name ...]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2016, 864
OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "art"


def rgb(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], float)


def wave(rng, n, rough, octaves=6):
    """Rolling line from -1 to 1."""
    x, out, amp = np.linspace(0, 1, n), np.zeros(n), 1.0
    for o in range(octaves):
        k = 2 ** o * 2
        pts = rng.uniform(-1, 1, k + 3)
        out += amp * np.interp(x * k, np.arange(k + 3), pts) if o > 1 else amp * smooth(x * k, pts)
        amp *= rough
    return out / np.max(np.abs(out))


def smooth(x, pts):
    i = x.astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    return pts[i] * (1 - f) + pts[i + 1] * f


def dabs(img, rng, inside, colors, count, size, slope):
    """Short brush strokes that stay inside a layer."""
    ys, xs = np.nonzero(inside)
    if not len(ys):
        return
    # Clear pixels carry a layer color too, or blurring would draw dark lines around each dab.
    mid = len(ys) // 2
    layer = Image.new("RGBA", (W, H), (*np.clip(colors(int(xs[mid]), int(ys[mid])), 0, 255).astype(int), 0))
    d = ImageDraw.Draw(layer)
    for _ in range(count):
        x, y = rng.integers(0, W), rng.integers(0, H)
        if not inside[y, x]:
            continue
        c = colors(x, y) + rng.normal(0, 5, 3)
        length, thick = size * rng.uniform(0.6, 1.8), size * rng.uniform(0.12, 0.35)
        a = slope(x, y) + rng.normal(0, 0.12)
        dx, dy = np.cos(a) * length / 2, np.sin(a) * length / 2
        nx, ny = -np.sin(a) * thick, np.cos(a) * thick
        shape = [(x - dx, y - dy), (x - dx * 0.4 + nx, y - dy * 0.4 + ny), (x + dx * 0.5 + nx * 0.8, y + dy * 0.5 + ny * 0.8), (x + dx, y + dy), (x - nx * 0.7, y - ny * 0.7)]
        d.polygon(shape, fill=(*np.clip(c, 0, 255).astype(int), int(rng.uniform(70, 170))))
    layer = layer.filter(ImageFilter.GaussianBlur(0.7))
    mask = Image.fromarray((inside * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    layer.putalpha(Image.fromarray((np.array(layer.getchannel("A"), float) * np.array(mask, float) / 255).astype("uint8")))
    img.alpha_composite(layer)


def fill(img, inside, color):
    mask = Image.fromarray((inside * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    img.paste(Image.new("RGBA", (W, H), tuple(int(v) for v in color) + (255,)), (0, 0), mask)


def sky(rng, top, low, cloud):
    t = np.linspace(0, 1, H)[:, None, None] ** 0.8
    img = Image.fromarray(np.clip(rgb(top) * (1 - t) + rgb(low) * t + np.zeros((H, W, 3)), 0, 255).astype("uint8")).convert("RGBA")
    everywhere = np.ones((H, W), bool)
    dabs(img, rng, everywhere, lambda x, y: rgb(top) * (1 - y / H) + rgb(low) * (y / H) + 6, 1500, 90, lambda x, y: 0.02)
    for _ in range(9):  # wind-drawn clouds
        cx, cy, long = rng.uniform(0, W), rng.uniform(50, 330), rng.uniform(140, 420)
        layer = Image.new("RGBA", (W, H), (*rgb(cloud).astype(int), 0))
        d = ImageDraw.Draw(layer)
        for _ in range(60):
            x, y = cx + rng.normal(0, long / 2.4), cy + rng.normal(0, 9)
            r = rng.uniform(5, 19) * np.exp(-((x - cx) / long) ** 2 * 2)
            d.ellipse([x - r * 5, y - r * 0.6, x + r * 5, y + r * 0.6], fill=(*rgb(cloud).astype(int), int(rng.uniform(30, 85))))
        img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(3)))
    return img


def canyon():
    rng = np.random.default_rng(8)
    img = sky(rng, "#e8924c", "#ffe6b4", "#fff3d8")
    yy, x = np.arange(H)[:, None], np.arange(W)
    # Ground line, tallest rock, how many rocks, sunlit color, shaded color.
    layers = [(560, 210, 8, "#f3cda0", "#dca183"), (620, 280, 6, "#ea9f6c", "#c0705a"), (690, 250, 4, "#dd7c4a", "#97443a"), (770, 0, 0, "#cf6a3c", "#8f3c28")]
    for n, (base, tall, count, light, dark) in enumerate(layers):
        edge = base + wave(rng, W, 0.45) * (10 + n * 6)
        shade = np.zeros(W)
        for i in range(count):
            cx = (i + rng.uniform(0.15, 0.85)) * W / count
            h, half = tall * rng.uniform(0.5, 1), rng.uniform(35, 150) * (1 + n * 0.25)
            rough = wave(rng, W, 0.8) * 7
            off = np.abs(x - cx + rough) - half
            # A flat top, near-upright walls with ledges, then a skirt of fallen rock.
            step = np.clip(off / 5, 0, 1) * h * 0.42 + np.clip((off - 14) / 6, 0, 1) * h * 0.2
            top = base - h + step + np.clip(off - 20, 0, None) * 0.75 + wave(rng, W, 0.7) * 3
            here = top < edge
            face = np.clip((x - cx) / (half + 30), -1, 1)
            shade = np.where(here, face, shade)
            edge = np.minimum(edge, top)
        inside = yy > edge[None, :]
        fill(img, inside, rgb(light) * 0.6 + rgb(dark) * 0.4)
        strata, cracks = wave(rng, H, 0.9, 7), wave(rng, W, 0.95, 8)

        def tone(px, y, light=light, dark=dark, strata=strata, cracks=cracks, shade=shade, base=base):
            wall = y < base  # rock face, not the plain below it
            k = 0.62 - shade[px] * 0.42 + strata[int(np.clip(y + cracks[px] * 6, 0, H - 1))] * (0.34 if wall else 0.12)
            k += cracks[px] * (0.22 if wall else 0.05) - (0 if wall else (y - base) / 500)
            k = np.clip(k, 0, 1)
            return rgb(light) * k + rgb(dark) * (1 - k)

        dabs(img, rng, inside, tone, 26000 + n * 3000, 15 + n * 5, lambda px, y: 0.02)
        rim = inside & (yy < edge[None, :] + 4 + n)
        dabs(img, rng, rim, lambda px, y, light=light: rgb(light) * 0.55 + rgb("#fff3d8") * 0.45, 90000, 13, lambda px, y: 0)
        haze = Image.new("RGBA", (W, H), (*rgb("#ffd9a0").astype(int), 0))
        t = np.clip((np.arange(H) - base + 130) / 130, 0, 1) * np.clip((base + 90 - np.arange(H)) / 90, 0, 1)
        haze.putalpha(Image.fromarray(np.repeat((t * (90 - n * 28))[:, None], W, 1).clip(0, 255).astype("uint8")))
        img.alpha_composite(haze)
        if n >= 2:  # dry shrubs
            d = ImageDraw.Draw(img)
            for _ in range(24):
                px = int(rng.uniform(0, W)); y = max(edge[px], base) + rng.uniform(4, 60); size = rng.uniform(5, 12)
                for _ in range(12):
                    a = rng.uniform(-2.9, -0.25)
                    d.line([(px, y), (px + np.cos(a) * size, y + np.sin(a) * size)], fill=(112 + int(rng.integers(0, 40)), 92, 48, 255), width=2)
    img.convert("RGB").save(OUT / "canyon.webp", quality=84)


def ice():
    rng = np.random.default_rng(12)
    img = sky(rng, "#5c93cf", "#dcedf8", "#ffffff")
    yy = np.arange(H)[:, None]
    layers = [(520, 250, "#dbe9f5", "#9dbedd"), (600, 280, "#f0f7fc", "#7fa8d1"), (700, 120, "#f6fbff", "#9cc0e0"), (780, 50, "#ffffff", "#b4d2ea")]
    for n, (base, tall, light, dark) in enumerate(layers):
        x = np.arange(W)
        edge = np.full(W, float(base)) + wave(rng, W, 0.5) * 18
        peaks = [(rng.uniform(0, W), tall * rng.uniform(0.5, 1), rng.uniform(1.0, 1.7)) for _ in range(9 if n < 2 else 0)]
        side = np.zeros(W)
        for cx, h, wide in peaks:
            shape = base - h + np.abs(x - cx) / wide * 1.25 + wave(rng, W, 0.75) * 11
            side = np.where(shape < edge, np.sign(x - cx), side)
            edge = np.minimum(edge, shape)
        if n >= 2:
            edge -= (wave(rng, W, 0.2, 2) + 1) * tall * 0.5
            side = np.sign(np.gradient(edge))
        inside = yy > edge[None, :]
        fill(img, inside, rgb(light) * 0.6 + rgb(dark) * 0.4)
        ribs = wave(rng, W, 0.85)

        def tone(px, y, light=light, dark=dark, side=side, edge=edge, ribs=ribs, n=n):
            depth = (y - edge[px]) / 300
            # Sun from the left: right faces are in blue shade, broken by ribs of rock and snow.
            bend = int(np.clip(px + (y - edge[px]) * 0.5 * side[px], 0, W - 1))
            k = np.clip(0.55 - side[px] * (0.38 if n < 2 else 0.12) + ribs[bend] * 0.3 + depth * 0.25, 0, 1)
            return rgb(light) * k + rgb(dark) * (1 - k)

        slope = (lambda px, y, side=side: side[px] * 0.85) if n < 2 else (lambda px, y: 0.03)
        dabs(img, rng, inside, tone, 11000 + n * 2000, 24 + n * 9, slope)
        if n >= 2:  # small snowy pines
            d = ImageDraw.Draw(img)
            for _ in range(26 if n == 2 else 0):
                px = int(rng.uniform(0, W)); y = edge[px] + rng.uniform(2, 46); s = rng.uniform(9, 20)
                for k in range(3):
                    w, top = s * (0.35 + k * 0.17), y - s * (2.1 - k * 0.6)
                    d.polygon([(px, top), (px - w, top + s * 0.9), (px + w, top + s * 0.9)], fill=(62, 104, 140, 255))
                    d.polygon([(px, top), (px - w, top + s * 0.9), (px - w * 0.1, top + s * 0.6)], fill=(232, 243, 251, 255))
    img.convert("RGB").save(OUT / "ice.webp", quality=82)


def land(img, rng, edge, light, dark, count, size, contrast=0.3):
    """One layer of ground lit from the left, brushed along its own slope."""
    yy = np.arange(H)[:, None]
    inside = yy > edge[None, :]
    fill(img, inside, rgb(light) * 0.55 + rgb(dark) * 0.45)
    lean = np.gradient(np.convolve(np.pad(edge, 20, "edge"), np.ones(41) / 41, "valid"))
    ribs = wave(rng, W, 0.8)

    def tone(x, y):
        depth = (y - edge[x]) / 260
        k = np.clip(0.62 - lean[x] * contrast * 1.6 + ribs[x] * 0.12 - depth * 0.45, 0, 1)
        return rgb(light) * k + rgb(dark) * (1 - k)

    dabs(img, rng, inside, tone, count, size, lambda x, y: np.arctan(lean[x]) * max(0, 1 - (y - edge[x]) / 160))
    return inside


def glow(img, x, y, r, color, strength):
    gy, gx = np.mgrid[0:H, 0:W]
    a = np.exp(-(((gx - x) / r) ** 2 + ((gy - y) / r) ** 2)) * strength
    layer = Image.new("RGBA", (W, H), (*rgb(color).astype(int), 0))
    layer.putalpha(Image.fromarray((a * 255).clip(0, 255).astype("uint8")))
    img.alpha_composite(layer)


def sand():
    rng = np.random.default_rng(21)
    img = sky(rng, "#3fa9e6", "#d9f4f6", "#ffffff")
    yy = np.arange(H)[:, None]
    sea = np.full(W, 520.0)
    # Far islands stand behind the water line.
    for cx, wide, tall in [(260, 240, 58), (820, 150, 36), (1500, 300, 78), (1870, 120, 30)]:
        x = np.arange(W)
        hump = 522 - tall * np.clip(1 - ((x - cx) / wide) ** 2, 0, None) ** 0.8 * (1 + wave(rng, W, 0.7) * 0.18)
        land(img, rng, np.where(np.abs(x - cx) < wide, hump, H + 9.0), "#8fc7a0", "#4f957f", 5000, 13)
    water = yy > sea[None, :]
    fill(img, water, rgb("#37b6c4"))
    dabs(img, rng, water, lambda x, y: rgb("#1f93b8") * (1 - (y - 520) / 200) + rgb("#7fe0d6") * ((y - 520) / 200) + rng.normal(0, 7), 16000, 34, lambda x, y: 0)
    shine = water & (yy < 660)
    dabs(img, rng, shine, lambda x, y: rgb("#e9fffb"), 900, 26, lambda x, y: 0)
    for base, tall, light, dark in [(655, 34, "#fbe6ae", "#dcb473"), (720, 44, "#ffdf96", "#cf9a55"), (795, 34, "#fbd184", "#bd8443")]:
        edge = base + wave(rng, W, 0.25, 3) * tall
        inside = land(img, rng, edge, light, dark, 26000, 26, 0.9)
        foam = (yy > edge[None, :] - 5) & (yy < edge[None, :] + 3)
        if base < 700:
            dabs(img, rng, foam, lambda x, y: rgb("#ffffff"), 60000, 12, lambda x, y: 0)
        d = ImageDraw.Draw(img)
        for _ in range(26):  # beach grass
            x = int(rng.uniform(0, W)); y = edge[x] + rng.uniform(2, 24)
            for _ in range(9):
                a = rng.uniform(-2.5, -0.6); r = rng.uniform(8, 19)
                d.line([(x, y), (x + np.cos(a) * r, y + np.sin(a) * r)], fill=(124 + int(rng.integers(0, 40)), 150, 72, 255), width=2)
    for x, y, h, bend in [(180, 700, 250, 60), (270, 716, 190, 40), (1640, 690, 270, -70), (1130, 705, 165, 34)]:
        palm(img, rng, x, y, h, bend)
    img.convert("RGB").save(OUT / "sand.webp", quality=84)


def palm(img, rng, x, y, h, bend):
    d = ImageDraw.Draw(img)
    at = lambda t: (x + bend * t * t, y - h * t)
    for i in range(40):
        (a, b), (c, e) = at(i / 40), at((i + 1) / 40)
        w = 6 * (1 - i / 60) * h / 200
        d.polygon([(a - w, b), (a + w, b), (c + w, e), (c - w, e)], fill=(150 - (i % 2) * 22, 108 - (i % 2) * 16, 66, 255))
        d.line([(a + w * 0.4, b), (c + w * 0.4, e)], fill=(104, 70, 44, 255), width=max(1, int(w * 0.8)))
    tx, ty = at(1)
    for a in np.linspace(-3.5, 0.36, 10):
        long = h * rng.uniform(0.42, 0.56)
        line = [(tx + np.cos(a) * long * t, ty + np.sin(a) * long * t * 0.75 + long * 0.75 * t * t) for t in np.linspace(0, 1, 16)]
        for i, (px, py) in enumerate(line[1:], 1):
            leaf = h * 0.13 * np.sin(np.pi * (i / 16) ** 0.7) + 2
            for side in (-1, 1):
                tone = rgb("#4f9d4a") * 0.7 + rgb("#b7d667") * 0.3 * (1 if side < 0 else 0) + rng.normal(0, 8)
                d.polygon([line[i - 1], (px, py), (px + np.cos(a) * leaf * 0.7, py + leaf * (0.9 if side > 0 else 0.25))], fill=(*np.clip(tone, 0, 255).astype(int), 255))
    for dx in (-5, 5):
        d.ellipse([tx + dx - 6, ty, tx + dx + 6, ty + 12], fill=(112, 72, 40, 255))


def lava():
    rng = np.random.default_rng(31)
    img = sky(rng, "#33142c", "#f08a48", "#8a3b3e")
    x = np.arange(W)
    glow(img, 1330, 250, 330, "#ff9a3c", 0.75)
    # A far range, then the volcano with its streams, then nearer ridges.
    land(img, rng, 590 + wave(rng, W, 0.6) * 60, "#a4524e", "#6a2f43", 16000, 20)
    side = np.abs(x - 1330)
    cone = 270 + np.maximum(0, side - 62) * 0.62 + wave(rng, W, 0.7) * 9 + np.where(side < 62, 12 - side * 0.12, 0)
    land(img, rng, cone, "#7d4150", "#331a30", 26000, 20, 0.5)
    flows = Image.new("RGBA", (W, H), (255, 110, 30, 0))
    d = ImageDraw.Draw(flows)
    for start, drift, end in [(-34, -0.5, 640), (6, 0.12, 700), (40, 0.62, 610), (20, 0.3, 520)]:
        px, py, wide = 1330.0 + start, 284.0, 9.0
        while py < end:
            nx = px + drift * 9 + rng.normal(0, 3)
            d.line([(px, py), (nx, py + 9)], fill=(255, 122, 34, 255), width=int(wide) + 3)
            d.line([(px, py), (nx, py + 9)], fill=(255, 224, 120, 255), width=max(2, int(wide * 0.45)))
            px, py, wide = nx, py + 8, max(3, wide - 0.05)
    img.alpha_composite(flows.filter(ImageFilter.GaussianBlur(11)))
    img.alpha_composite(flows.filter(ImageFilter.GaussianBlur(1)))
    for n in range(46):  # smoke leaning with the wind
        t = n / 46
        glow(img, 1330 + t * 420 + rng.normal(0, 14), 236 - t * 210 + rng.normal(0, 12), 34 + t * 95, "#5a2c3a", 0.2 * (1 - t))
    for base, tall, light, dark in [(660, 60, "#6a3648", "#2c1628"), (740, 46, "#4d2a3c", "#1f1120"), (815, 30, "#3a2230", "#160c18")]:
        edge = base + wave(rng, W, 0.62) * tall
        inside = land(img, rng, edge, light, dark, 24000, 24, 0.5)
        cracks = Image.new("RGBA", (W, H), (255, 110, 30, 0))
        d = ImageDraw.Draw(cracks)
        for _ in range(12):
            px = rng.uniform(0, W); py = edge[int(px)] + rng.uniform(26, 90)
            for _ in range(int(rng.uniform(5, 13))):
                nx, ny = px + rng.uniform(5, 22), py + rng.normal(0, 7)
                d.line([(px, py), (nx, ny)], fill=(255, 140, 50, 255), width=3)
                px, py = nx, ny
        for blur in (9, 1):
            layer = np.array(cracks.filter(ImageFilter.GaussianBlur(blur)))
            layer[..., 3] = layer[..., 3] * inside
            img.alpha_composite(Image.fromarray(layer))
    img.convert("RGB").save(OUT / "lava.webp", quality=84)


def clouds():
    rng = np.random.default_rng(41)
    img = sky(rng, "#5aa9ea", "#ffe3d2", "#ffffff")
    glow(img, 420, 380, 380, "#fff3cf", 0.7)
    x = np.arange(W)
    layers = [(500, 46, 34, "#fff4ef", "#e9b9c4"), (590, 62, 26, "#ffffff", "#c9b8e0"), (690, 78, 20, "#ffffff", "#a9c4ec"), (790, 80, 16, "#ffffff", "#93bdec")]
    for n, (base, big, count, light, dark) in enumerate(layers):
        edge = np.full(W, base + 26.0)
        heart = np.full(W, float(base))
        heap = wave(rng, W, 0.4, 3)
        for i in range(count * 3):
            cx, r = rng.uniform(-40, W + 40), big * rng.uniform(0.45, 1.15)
            cy = base + 14 - heap[int(np.clip(cx, 0, W - 1))] * 34 - rng.uniform(0, 18)
            top = cy - np.sqrt(np.clip(r * r - (x - cx) ** 2, 0, None))
            here = (np.abs(x - cx) < r) & (top < edge)
            heart = np.where(here, cx, heart) if i else np.where(here, cx, x)
            edge = np.where(here, top, edge)
        yy = np.arange(H)[:, None]
        inside = yy > edge[None, :]
        fill(img, inside, rgb(light) * 0.7 + rgb(dark) * 0.3)

        def tone(px, y, edge=edge, heart=heart, light=light, dark=dark, big=big):
            k = np.clip(1.06 - (y - edge[px]) / (big * 1.7) - np.clip((px - heart[px]) / big, -0.6, 1) * 0.3, 0.05, 1)
            return rgb(light) * k + rgb(dark) * (1 - k)

        dabs(img, rng, inside, tone, 22000, 26 + n * 4, lambda px, y: rng.normal(0, 0.7))
        if n == 0:
            for cx, cy, wide in [(1480, 330, 120), (980, 420, 62), (1790, 440, 50)]:
                island(img, rng, cx, cy, wide)
    img.convert("RGB").save(OUT / "clouds.webp", quality=84)


def island(img, rng, cx, cy, wide):
    """A small floating piece of land."""
    x, yy = np.arange(W), np.arange(H)[:, None]
    off = (x - cx) / wide
    here = np.abs(off) < 1
    top = np.where(here, cy - 0.2 * wide * np.sqrt(np.clip(1 - off ** 2, 0, None)) + wave(rng, W, 0.7) * 2, H)
    low = np.where(here, cy + wide * 1.05 * np.clip(1 - np.abs(off), 0, None) ** 0.8 * (0.85 + wave(rng, W, 0.95, 8) * 0.25), 0)
    rock = (yy > top[None, :]) & (yy < low[None, :])
    fill(img, rock, rgb("#a98a86"))
    dabs(img, rng, rock, lambda px, y: rgb("#c9aaa0") * (0.5 - off[px] * 0.4) + rgb("#76607a") * (0.5 + off[px] * 0.4), 60000, 12, lambda px, y: 1.4)
    grass = rock & (yy < cy + wide * 0.05)
    fill(img, grass, rgb("#86c46d"))
    dabs(img, rng, grass, lambda px, y: rgb("#a5da7c") * (0.6 - off[px] * 0.3) + rgb("#5c9d68") * (0.4 + off[px] * 0.3), 90000, 9, lambda px, y: 0)


def moon():
    rng = np.random.default_rng(51)
    img = sky(rng, "#070b1e", "#27346a", "#1b2552")
    d = ImageDraw.Draw(img)
    for _ in range(420):
        x, y, r = rng.uniform(0, W), rng.uniform(0, 600), rng.uniform(0.5, 1.9)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(*np.clip(rgb("#e6ecff") + rng.normal(0, 14, 3), 0, 255).astype(int), int(rng.uniform(110, 255))))
    earth(img, rng, 1460, 235, 104)
    x = np.arange(W)
    for base, tall, light, dark, pits in [(560, 74, "#8f97b8", "#3f466f", 0), (640, 56, "#b3bad2", "#555d86", 9), (730, 44, "#ccd2e2", "#666e94", 8), (805, 26, "#d9deea", "#6c7499", 7)]:
        edge = base + wave(rng, W, 0.45 if pits else 0.62, 5) * tall
        inside = land(img, rng, edge, light, dark, 26000, 24, 0.6)
        for _ in range(pits):
            cx = rng.uniform(0, W); r = rng.uniform(16, 60) * base / 760
            cy = edge[int(cx)] + r * 0.5 + rng.uniform(12, 60)
            layer = Image.new("RGBA", (W, H), (*rgb(dark).astype(int), 0))
            e = ImageDraw.Draw(layer)
            e.ellipse([cx - r * 1.12, cy - r * 0.36, cx + r * 1.12, cy + r * 0.4], fill=(*rgb(light).astype(int), 235))
            e.ellipse([cx - r, cy - r * 0.27, cx + r, cy + r * 0.3], fill=(*(rgb(dark) * 0.9).astype(int), 255))
            e.ellipse([cx - r * 0.72, cy - r * 0.06, cx + r * 0.98, cy + r * 0.29], fill=(*(rgb(dark) * 0.6 + rgb(light) * 0.4).astype(int), 255))
            layer = np.array(layer.filter(ImageFilter.GaussianBlur(1.6)))
            layer[..., 3] = layer[..., 3] * inside
            img.alpha_composite(Image.fromarray(layer))
    img.convert("RGB").save(OUT / "moon.webp", quality=84)


def earth(img, rng, cx, cy, r):
    glow(img, cx, cy, r * 1.35, "#6fb4ff", 0.5)
    gy, gx = np.mgrid[0:H, 0:W]
    u, v = (gx - cx) / r, (gy - cy) / r
    disc = u * u + v * v < 1
    z = np.sqrt(np.clip(1 - u * u - v * v, 0, None))
    lines = [wave(rng, 1000, 0.7) for _ in range(6)]
    pick = lambda n, t: lines[n][np.clip((t + 1.6) / 3.2 * 999, 0, 999).astype(int)]
    shore = pick(0, u + pick(1, v) * 0.5) + pick(2, v - u * 0.4)
    veil = pick(3, v * 1.1 + pick(4, u) * 0.2) + pick(5, u * 0.6 + v) * 0.4
    color = np.where((shore > 0.62)[..., None], rgb("#6fae62"), rgb("#2467c4"))
    color = np.where((np.abs(v) > 0.88)[..., None] | (veil > 0.55)[..., None], rgb("#f2f8ff"), color)
    lit = np.clip(0.25 + 0.95 * (-0.55 * u - 0.45 * v + 0.62 * z), 0.12, 1)[..., None]
    layer = np.dstack([np.clip(color * lit, 0, 255), disc * 255.0]).astype("uint8")
    img.alpha_composite(Image.fromarray(layer).filter(ImageFilter.GaussianBlur(1.1)))


PAINTINGS = {"canyon": canyon, "ice": ice, "sand": sand, "lava": lava, "clouds": clouds, "moon": moon}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or PAINTINGS:
        PAINTINGS[name]()
