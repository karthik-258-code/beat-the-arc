"""Paints the canyon and ice backgrounds from layered ridges and brush dabs.

Run: uv run --with numpy --with pillow python tools/paint_places.py
"""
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


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    canyon()
    ice()
