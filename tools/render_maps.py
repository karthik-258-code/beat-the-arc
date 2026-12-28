"""Renders the land behind the story map: real terrain seen from a high hillside, one for each stage.

The land is a height field with sun, shadows, water, haze and thousands of small trees or rocks.
Needs numpy, pillow and scipy. Run: python tools/render_maps.py [name ...]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates

W, H = 1400, 1900
# The camera looks down at this angle. Land farther up the picture is farther away.
PITCH = np.radians(52)
OUT = Path(__file__).resolve().parent.parent / 'src/assets/art'


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def lerp(a, b, t):
    return a + (b - a) * t


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    """A soft blur of a float picture, done at a smaller size when it is wide."""
    k = max(1, int(r / 3))
    im = Image.fromarray(a.astype(np.float32))
    small = im.resize((max(2, im.width // k), max(2, im.height // k)), Image.BOX)
    pad = int(3 * r / k) + 2
    x = np.pad(np.asarray(small), pad, mode='edge')
    t = np.arange(-pad, pad + 1)
    g = np.exp(-(t * k / r) ** 2 / 2)
    g /= g.sum()
    x = np.apply_along_axis(np.convolve, 0, x, g, 'same')
    x = np.apply_along_axis(np.convolve, 1, x, g, 'same')
    return np.asarray(Image.fromarray(x[pad:-pad, pad:-pad].astype(np.float32)).resize(im.size, Image.BICUBIC))


class Land:
    def __init__(self, seed, relief):
        self.rng = np.random.default_rng(seed)
        self.relief = relief
        self.shape = (int((H + relief * 1.4) / np.sin(PITCH)) + 40, W)
        self.y, self.x = np.mgrid[0:self.shape[0], 0:W].astype(np.float32)
        # 0 at the bottom of the picture, 1 at the far end.
        self.far = self.y / self.shape[0]

    def noise(self, size, squash=1.0):
        """Smooth random hills about `size` pixels wide, from -1 to 1."""
        rows, cols = int(self.shape[0] / size * squash) + 4, int(W / size) + 4
        grid = Image.fromarray(self.rng.uniform(-1, 1, (rows, cols)).astype(np.float32))
        fx, fy = self.rng.uniform(0, 1, 2)
        box = (1 + fx, 1 + fy, 1 + fx + W / size, 1 + fy + self.shape[0] / size * squash)
        return np.asarray(grid.resize((W, self.shape[0]), Image.BICUBIC, box=box)) * 1.4

    def fbm(self, size, octaves=6, gain=.5, eroded=0.0, ridged=False):
        """Hills on hills. With `eroded`, slopes stay smooth and ridges stay rough, as rain leaves them."""
        out, amp = np.zeros(self.shape, np.float32), 1.0
        dx, dy = np.zeros(self.shape, np.float32), np.zeros(self.shape, np.float32)
        for _ in range(octaves):
            n = self.noise(size)
            if ridged:
                n = 1 - 2 * np.abs(n)
            if eroded:
                gy, gx = np.gradient(n)
                dx += gx * size
                dy += gy * size
                n = n / (1 + eroded * (dx * dx + dy * dy))
            out += n * amp
            amp *= gain
            size /= 2.03
        return out

    def warp(self, a, by, size):
        """Pushes a picture around, so nothing stays regular."""
        ox, oy = self.noise(size) * by, self.noise(size) * by
        # Read between the pixels: whole ones would leave tiny stairs on every slope.
        return map_coordinates(a, (self.y + oy, self.x + ox), order=3, mode='nearest').astype(np.float32)

    def light(self, h, sun=(-.62, .38, .5), shadow=1.0, reach=260):
        """Sunlight from 0 to 1 with cast shadows, and how open each spot is to the sky."""
        gy, gx = np.gradient(h)
        n = np.sqrt(gx * gx + gy * gy + 1)
        s = np.array(sun) / np.linalg.norm(sun)
        lit = np.clip((-gx * s[0] - gy * s[1] + s[2]) / n, 0, 1)
        flat = np.hypot(s[0], s[1])
        dark = np.zeros(self.shape, np.float32)
        d = 2.0
        while d < reach:
            ox, oy = int(round(s[0] / flat * d)), int(round(s[1] / flat * d))
            other = np.roll(h, (-oy, -ox), (0, 1))
            if ox < 0:
                other[:, :-ox] = -1e6
            elif ox > 0:
                other[:, -ox:] = -1e6
            if oy > 0:
                other[-oy:] = -1e6
            dark = np.maximum(dark, step(0, 3 + d * .05, other - h - d * s[2] / flat))
            d *= 1.05
            d += .5
        dark = blur(dark, 1.8)
        sky = np.clip(1 - (blur(h, 22) - h) / 26, .35, 1.15) * np.clip(1 - (blur(h, 5) - h) / 9, .5, 1.1)
        return lit * (1 - dark * shadow), sky

    def view(self, h, *layers):
        """Looks at the land from the hillside: near land hides what is behind it."""
        fine = 3
        out = [np.zeros((H * fine, W) + a.shape[2:], np.float32) for a in layers]
        rise, tilt = np.cos(PITCH), np.sin(PITCH)
        base = H + 20 + self.relief * rise
        top = np.full(W, H * fine + 1, np.float32)
        cols = np.arange(W)
        self.top_at = base - self.y * tilt - h * rise
        for r in range(self.shape[0]):
            y = self.top_at[r] * fine
            seen = y < top
            lo = np.maximum(np.ceil(y), 0).astype(int)
            hi = np.minimum(np.ceil(top), H * fine).astype(int)
            most = int((hi - lo)[seen].max(initial=0))
            for k in range(most):
                on = seen & (lo + k < hi)
                # Between two rows of land, the colors run into each other.
                f = np.clip((lo[on] + k - y[on]) / np.maximum(self.top_at[max(r - 1, 0), on] * fine - y[on], 1), 0, 1)
                for a, o in zip(layers, out):
                    o[lo[on] + k, cols[on]] = lerp(a[r, on], a[max(r - 1, 0), on], f.reshape(f.shape + (1,) * (a.ndim - 2)))
            top = np.minimum(top, y)
        return [o.reshape((H, fine, W) + o.shape[2:]).mean(1) for o in out]

    def scatter(self, picture, where, sprites, count, size, shade=None, drop=.45):
        """Stands small things on the land, the far ones first."""
        r = self.rng.integers(0, self.shape[0], count * 6)
        c = self.rng.integers(0, W, count * 6)
        keep = self.rng.uniform(0, 1, count * 6) < where[r, c]
        r, c = r[keep][:count], c[keep][:count]
        # Hidden behind a hill when nearer land reaches higher on the screen.
        hidden = np.minimum.accumulate(self.top_at, 0)
        im = Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
        dark = Image.new('L', (W, H))
        spots = []
        for i in np.argsort(-r):
            y = self.top_at[r[i], c[i]]
            if y > hidden[r[i], c[i]] + 5 or not -30 < y < H + 30:
                continue
            s = size * self.rng.uniform(.65, 1.35)
            spots.append((int(c[i]), int(y), s, self.rng.integers(len(sprites)), 1.0 if shade is None else float(shade[r[i], c[i]])))
        for x, y, s, _, _ in spots:
            w = max(3, int(s * 1.5))
            blob = Image.new('L', (w, max(2, int(s * .55))), 0)
            blob.paste(int(255 * drop), (0, 0, w, blob.height))
            mask = _oval(w, blob.height)
            dark.paste(Image.new('L', blob.size, int(255 * drop)), (int(x - w * .1), int(y - blob.height * .6)), mask)
        dark = dark.filter(ImageFilter.GaussianBlur(1.6))
        im = Image.composite(Image.new('RGBA', im.size, (12, 18, 26, 255)), im, dark)
        cache = {}
        for x, y, s, k, light in spots:
            px, tone = max(4, int(s * 2)), round(light * 5)
            key = (px, k, tone)
            if key not in cache:
                sp = sprites[k]
                sp = sp.resize((px, int(px * sp.height / sp.width)), Image.LANCZOS)
                a = np.asarray(sp, np.float32).copy()
                a[..., :3] *= .5 + .5 * tone / 5
                cache[key] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
            sp = cache[key]
            im.alpha_composite(sp, (max(0, x - sp.width // 2), max(0, y - sp.height + 2))) if 0 <= x - sp.width // 2 and 0 <= y - sp.height + 2 else None
        return np.asarray(im.convert('RGB'), np.float32) / 255


_ovals = {}


def _oval(w, h):
    if (w, h) not in _ovals:
        y, x = np.mgrid[0:h, 0:w]
        d = np.hypot((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1)
        _ovals[w, h] = Image.fromarray((np.clip(1.2 - d, 0, 1) * 255).astype(np.uint8))
    return _ovals[w, h]


def crowns(rng, light, dark, kinds=8, pointed=False):
    """Tree tops lit from the left: a cloud of leaf clumps, or the layers of a fir."""
    out = []
    n = 96
    for _ in range(kinds):
        tall = int(n * (1.55 if pointed else 1.05))
        y, x = np.mgrid[0:tall, 0:n].astype(np.float32)
        img, alpha = np.zeros((tall, n, 3), np.float32), np.zeros((tall, n), np.float32)
        tint = rng.uniform(.82, 1.14) * np.array([rng.uniform(.94, 1.1), 1, rng.uniform(.88, 1.05)])
        for i in range(90 if not pointed else 130):
            if pointed:
                t = i / 130
                half = (1 - (1 - t) ** .9 * .97) * n * .36
                cx, cy = n / 2 + rng.uniform(-1, 1) * half, 6 + (1 - (1 - t)) * (tall - 18) + rng.uniform(-3, 3)
                r = 4 + 7 * t
            else:
                a, d = rng.uniform(0, 6.28), np.sqrt(rng.uniform(0, 1)) * n * .33
                cx, cy, r = n / 2 + np.cos(a) * d, tall * .52 + np.sin(a) * d * .95, rng.uniform(7, 14)
            dx, dy = (x - cx) / r, (y - cy) / r
            q = dx * dx + dy * dy
            cover = np.clip((1.05 - q) * 3, 0, 1)
            side = (cx - n / 2) / (n * .36) * .5 + (cy / tall - .45) * .9
            lit = np.clip(.62 - side * .75 - dx * .22 - dy * .3 + rng.uniform(-.12, .12), 0, 1)
            col = lerp(dark, light, lit[..., None]) * tint
            img = lerp(img, col, cover[..., None])
            alpha = np.maximum(alpha, cover)
        out.append(Image.fromarray((np.clip(np.dstack([img, alpha]), 0, 1) * 255).astype(np.uint8), 'RGBA'))
    return out


def finish(name, img, land, haze, strength, contrast=1.08, grain=.012):
    """Air between the eye and the far land, then film-like tones."""
    y = np.linspace(1, 0, H, dtype=np.float32)[:, None]
    air = np.clip(step(.52, 1.02, y + blur(land.rng.uniform(-1, 1, (H, W)), 90) * 2.2) * strength, 0, 1)[..., None]
    img = lerp(img, haze, air)
    img = np.clip((img - .5) * contrast + .5, 0, 1)
    img = img + land.rng.normal(0, grain, (H, W, 1))
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1, 40, 2))
    im.save(OUT / f'map-{name}.webp', quality=74, method=6)
    print(name, (OUT / f'map-{name}.webp').stat().st_size // 1024, 'KB')


def shaded(color, lit, sky, sun=(1.18, 1.08, .9), air=(.36, .44, .58)):
    return color * (lit[..., None] * np.array(sun, np.float32) + sky[..., None] * np.array(air, np.float32))


def mix(*pairs):
    """Colors laid over each other: first a base, then (color, how much) pairs."""
    out = pairs[0]
    for color, much in pairs[1:]:
        out = lerp(out, color, np.clip(much, 0, 1)[..., None])
    return out.astype(np.float32)


def banks(a, at, wander=90):
    """How far each spot is from a river that winds up the picture."""
    return np.abs(a.x - W * at + a.noise(330) * wander + a.noise(80) * 12)


def water(a, near, wide, shore, deep):
    """Still water: pale at the edge, dark in the middle, with a little of the sky in it."""
    t = step(0, wide, wide - near) + a.fbm(120, 3) * .1
    return mix(np.broadcast_to(rgb(shore), a.shape + (3,)), (rgb(deep), t)) * (1 + a.fbm(9, 2)[..., None] * .035)


def grass():
    a = Land(5, 200)
    hills = a.warp(a.fbm(520, 7, .46, .35), 40, 200)
    river = banks(a, .66 + .2 * np.sin(a.far * 7.2 + .6))
    h = 6 + (hills + .95) * 58 * step(10, 420, river) + step(20, 60, river) * 5 + a.far * 30
    wet = river < 24
    h[wet] = 5
    lit, sky = a.light(h, shadow=.8)
    slope = np.hypot(*np.gradient(h))
    field = a.fbm(210, 5)
    color = mix(np.broadcast_to(rgb('#74863f'), a.shape + (3,)), (rgb('#939a50'), step(-.2, .7, field)), (rgb('#ada25f'), step(.35, 1.1, a.fbm(260, 5)) * .75),
                (rgb('#53703a'), step(.1, -.8, field) * .8), (rgb('#8a8168'), step(.55, .95, slope) * .7), (rgb('#b5a67c'), step(40, 25, river) * .7))
    img = shaded(color * (1 + a.fbm(16, 3)[..., None] * .1), lit, sky)
    img = np.where(wet[..., None], water(a, river, 24, '#7d9a94', '#35606c'), img)
    view, = a.view(h, img)
    woods = step(.28, .55, a.fbm(170, 4) + (hills - .2) * .25) * (river > 46) * (slope < .9)
    view = a.scatter(view, np.clip(woods + .012 * (river > 40), 0, 1), crowns(a.rng, rgb('#94a552'), rgb('#26401f')), 8500, 12, np.clip(lit * 1.5, .3, 1))
    finish('grass', view, a, rgb('#c9d8dc'), .8)


def sand():
    a = Land(21, 150)
    coast = a.x - W * (.70 + .13 * np.sin(a.far * 6.1 + 2.2)) + a.noise(420) * 130 + a.noise(120) * 26 + a.fbm(40, 3) * 4
    inland = step(-20, -420, coast)
    dunes = a.warp(a.fbm(300, 6, .45, .3), 60, 240)
    wind = np.sin((a.x * .5 + a.y * .86 + a.noise(200) * 70) / 5.5)
    h = 8 + np.clip(-coast, -60, 500) * .035 + (dunes + .9) * 48 * inland + wind * .5 * inland
    sea = coast > 0
    h = np.where(sea, 8, h)
    lit, sky = a.light(h, shadow=.75)
    grain = a.fbm(12, 3)[..., None]
    color = mix(np.broadcast_to(rgb('#d9bf8f'), a.shape + (3,)), (rgb('#c7a570'), step(0, .9, a.fbm(230, 4)) * .8), (rgb('#8b9058'), step(.35, .8, a.fbm(150, 5) + inland * .3 - .2) * inland * .7),
                (rgb('#a78c62'), step(-46, -8, coast) * .85)) * (1 + grain * .05)
    img = shaded(color, lit, sky, (1.1, 1.02, .88))
    depth = coast + a.fbm(170, 4) * 60
    shallows = mix(np.broadcast_to(rgb('#b9cfae'), a.shape + (3,)), (rgb('#5fb3ac'), step(5, 70, depth)), (rgb('#24829a'), step(60, 210, depth)), (rgb('#15587c'), step(190, 480, depth)))
    reef = step(.25, .75, a.fbm(95, 5)) * step(60, 140, coast) * step(420, 260, coast)
    shallows = mix(shallows, (rgb('#2f6a66'), reef * .5)) * (1 + a.fbm(11, 3)[..., None] * .05)
    foam = np.zeros(a.shape, np.float32)
    for at, wide, much in ((4, 4, .95), (26, 5, .6), (58, 5, .38)):
        foam = np.maximum(foam, np.exp(-((coast - at - a.fbm(60, 3) * 9) / wide) ** 2) * much * step(-.7, .3, a.fbm(26, 3)))
    img = np.where(sea[..., None], mix(shallows, (rgb('#f4f7f2'), foam)), img)
    view, = a.view(h, img)
    green = step(.4, .75, a.fbm(150, 4) + inland * .35 - .2) * inland * (coast < -90)
    view = a.scatter(view, np.clip(green * .9 + .012 * (coast < -70), 0, 1), crowns(a.rng, rgb('#9aa85a'), rgb('#33502b')), 3600, 11, np.clip(lit * 1.5, .3, 1))
    finish('sand', view, a, rgb('#dfe9e6'), .75)


def canyon():
    a = Land(33, 330)
    river = banks(a, .42 + .22 * np.sin(a.far * 6.4 + 3.6), 120)
    raw = a.warp(a.fbm(430, 7, .5, .22), 50, 170)
    deep = step(24, 480, river + a.fbm(200, 5) * 130)
    tall = np.clip(deep * 1.15 + raw * .22 * deep, 0, 1.4)
    shelf = tall * 7
    shelf = (np.floor(shelf) + step(.62, 1, shelf % 1)) / 7
    h = 6 + lerp(tall, shelf, .8) * 185 + a.fbm(24, 3) * 1.6 * step(30, 60, river)
    wet = river < 17
    h[wet] = 5
    lit, sky = a.light(h, shadow=.72, reach=330)
    slope = np.hypot(*np.gradient(h))
    layer = h + a.fbm(140, 4) * 5
    bands = .5 + .5 * np.sin(layer / 4.6) * np.sin(layer / 11.3 + 1)
    rock = mix(np.broadcast_to(rgb('#b5653f'), a.shape + (3,)), (rgb('#d79a68'), bands), (rgb('#84402c'), step(.6, .95, .5 + .5 * np.sin(layer / 7.7))))
    top = mix(np.broadcast_to(rgb('#c08a5c'), a.shape + (3,)), (rgb('#a99365'), step(0, .8, a.fbm(180, 5)) * .7), (rgb('#9c5a3a'), step(.2, .9, a.fbm(90, 5)) * .5))
    color = lerp(top, rock, step(.35, .9, slope)[..., None])
    color = mix(color, (rgb('#7f8a4f'), step(75, 26, river) * .7)) * (1 + a.fbm(10, 3)[..., None] * .07)
    img = shaded(color, lit, sky, (1.16, 1.02, .84), (.42, .42, .5))
    img = np.where(wet[..., None], water(a, river, 17, '#8b9a83', '#3e6a68'), img)
    view, = a.view(h, img)
    brush = (slope < .4) * (.05 + .5 * step(.3, .8, a.fbm(130, 4))) + step(70, 34, river) * .7
    view = a.scatter(view, np.clip(brush * (river > 24), 0, 1), crowns(a.rng, rgb('#9a9a5c'), rgb('#3d4a2a')), 4200, 7, np.clip(lit * 1.5, .3, 1))
    finish('canyon', view, a, rgb('#ecd9c0'), .7)


def clouds():
    a = Land(47, 260)
    swell = a.fbm(560, 4)
    low = np.full(a.shape, -40, np.float32)
    # Heaps of round puffs, big ones first and small ones crowding on top of them.
    for size, count, lift in ((105, 150, 0), (62, 700, 24), (34, 2600, 44), (20, 5000, 50)):
        below = blur(np.maximum(low, 0), 10)
        for _ in range(count):
            cx, cy = a.rng.uniform(-40, W + 40), a.rng.uniform(-40, a.shape[0] + 40)
            ix, iy = int(np.clip(cx, 0, W - 1)), int(np.clip(cy, 0, a.shape[0] - 1))
            thick = swell[iy, ix]
            if thick < -.05 + a.rng.uniform(-.12, .12):
                continue
            r = size * a.rng.uniform(.6, 1.25) * float(np.clip(.55 + thick, .5, 1.25))
            x0, x1, y0, y1 = int(max(0, cx - r)), int(min(W, cx + r + 1)), int(max(0, cy - r)), int(min(a.shape[0], cy + r + 1))
            if x1 <= x0 or y1 <= y0:
                continue
            q = 1 - ((a.x[y0:y1, x0:x1] - cx) ** 2 + (a.y[y0:y1, x0:x1] - cy) ** 2) / (r * r)
            top = np.where(q > 0, np.sqrt(np.maximum(q, 0)) * r * .85 + (below[iy, ix] * .86 if lift else 0), -40)
            low[y0:y1, x0:x1] = np.maximum(low[y0:y1, x0:x1], top)
    cover = blur((low > 12).astype(np.float32), 9)
    cover = np.clip(cover + a.warp(a.fbm(40, 5), 12, 40) * .22 * step(0, .3, cover), 0, 1)
    h = blur(np.maximum(low, 0), 7) * .62 + blur(np.maximum(low, 0), 2.5) * .2 + a.warp(a.fbm(60, 5), 14, 50) * 5 * cover
    lit, sky = a.light(h, (-.6, .3, .55), shadow=.55)
    lit, sky = lerp(lit, blur(lit, 9), .6), lerp(blur(sky, 4), 1, .35)
    img = np.array((.98, .97, .96), np.float32) * (lit[..., None] * np.array((.62, .55, .47), np.float32) + sky[..., None] * np.array((.47, .52, .62), np.float32))
    below = mix(np.broadcast_to(rgb('#5b86ad'), a.shape + (3,)), (rgb('#4a749f'), step(-.2, .9, a.fbm(260, 4)) * .7), (rgb('#86a9c4'), step(.1, 1, a.fbm(420, 4)) * .5))
    veil = step(-.55, -.05, swell + a.fbm(120, 4) * .2)[..., None] * .4
    img = lerp(lerp(below, np.array((.86, .9, .95), np.float32), veil), img, step(.1, .95, cover)[..., None])
    view, = a.view(h, img)
    view = lerp(view, np.stack([blur(view[..., i], 3) for i in range(3)], -1), .55)
    finish('clouds', view, a, rgb('#f3e6dc'), .75, 1.1, .006)


def ice():
    a = Land(58, 400)
    at = .55 + .2 * np.sin(a.far * 5.6 + 1.2)
    river = banks(a, at, 110)
    peaks = np.zeros(a.shape, np.float32)
    size, amp, hold = 430, 1.0, 1.0
    # Sharp crests, with fine crags only high up.
    for _ in range(7):
        n = (1 - np.abs(a.warp(a.noise(size), size * .16, size * .8))) ** 2
        peaks += n * amp * hold
        hold = np.clip(n * 1.5, 0, 1) * hold if size > 60 else hold
        size, amp = size / 2.07, amp * .5
    h = 8 + np.clip(peaks - .35, 0, 3) * 165 * step(40, 420, river) + step(26, 60, river) * 5
    wet = river < 30
    h[wet] = 5
    lit, sky = a.light(h, (-.66, .3, .5), shadow=.7, reach=340)
    slope = np.hypot(*np.gradient(blur(h, 1.5)))
    bare = step(1.15, 1.75, slope + a.fbm(26, 4) * .35)
    color = mix(np.broadcast_to(rgb('#eef3f7'), a.shape + (3,)), (rgb('#626a74'), bare * .85), (rgb('#cddde8'), step(.2, 1, a.fbm(150, 4)) * .5))
    img = shaded(color, lit, sky, (.86, .80, .70), (.36, .45, .60))
    frozen = mix(water(a, river, 30, '#b9d6e3', '#6fa3bd'), (rgb('#eaf2f6'), step(.1, .7, a.fbm(60, 5)) * .75))
    img = np.where(wet[..., None], frozen * .92, img)
    view, = a.view(h, img)
    trees = step(.1, .5, a.fbm(170, 4)) * (slope < .95) * step(135, 70, h) * (river > 44)
    firs = crowns(a.rng, rgb('#7f9a8c'), rgb('#1d3533'), pointed=True)
    view = a.scatter(view, np.clip(trees + .012 * (slope < .6) * (river > 44), 0, 1), firs, 7000, 9, np.clip(lit * 1.4, .35, 1), .4)
    finish('ice', view, a, rgb('#d5e3ef'), .8, 1.1)


def lava():
    a = Land(64, 300)
    rough = a.warp(a.fbm(420, 8, .52, .15), 50, 180)
    flow = banks(a, .5 + .24 * np.sin(a.far * 5.2 + 4.4), 150)
    side = np.abs(a.warp(a.noise(300), 60, 130)) * 300
    river = np.minimum(flow, side + 9 + 60 * step(200, 700, flow))
    h = 8 + (rough + 1) * 62 * step(6, 260, river) + step(12, 44, river) * 12 + a.fbm(20, 4) * 3.4 * step(14, 40, river)
    hot = step(17, 7, river + a.fbm(30, 3) * 4)
    lit, sky = a.light(h, shadow=.75)
    color = mix(np.broadcast_to(rgb('#463f42'), a.shape + (3,)), (rgb('#5c4a46'), step(0, .9, a.fbm(200, 5)) * .8), (rgb('#2c282d'), step(.1, -.8, a.fbm(120, 5)) * .8), (rgb('#74594a'), step(.5, 1.1, a.fbm(260, 5)) * .5))
    img = shaded(color * (1 + a.fbm(9, 3)[..., None] * .16), lit, sky, (1.02, .84, .72), (.36, .37, .46))
    crust = step(.12, .62, a.warp(a.fbm(34, 4), 14, 40))
    glow = mix(np.broadcast_to(rgb('#ff7a1c'), a.shape + (3,)), (rgb('#ffd166'), step(8, 0, river)), (rgb('#4a1d17'), crust * .9))
    img = lerp(img, glow, hot[..., None])
    heat = hot * (1 - crust * .75)
    halo = blur(heat, 12) * .55 + blur(heat, 45) * .55
    img = img + halo[..., None] * np.array((.95, .30, .07), np.float32) * (1 - hot[..., None] * .8)
    view, = a.view(h, img)
    smoke = step(.2, 1.3, blur(a.rng.uniform(-1, 1, (H, W)), 60) * 38)[..., None] * .22
    view = lerp(view, np.array((.42, .34, .34), np.float32), smoke)
    finish('lava', view, a, rgb('#6d4a45'), .8, 1.12)


def moon():
    a = Land(79, 220)
    h = 60 + a.fbm(560, 8, .5, .05) * 34
    for _ in range(620):
        r = float(6 * (1 - a.rng.uniform()) ** -.72)
        if r > 190:
            continue
        cx, cy = a.rng.uniform(-60, W + 60), a.rng.uniform(-60, a.shape[0] + 60)
        x0, x1, y0, y1 = int(max(0, cx - r * 2)), int(min(W, cx + r * 2)), int(max(0, cy - r * 2)), int(min(a.shape[0], cy + r * 2))
        if x1 <= x0 or y1 <= y0:
            continue
        d = np.hypot(a.x[y0:y1, x0:x1] - cx, a.y[y0:y1, x0:x1] - cy) / r
        age, deep = a.rng.uniform(.35, 1), min(r * .34, 30)
        bowl = np.where(d < 1, (d * d - 1) * deep, 0) + np.exp(-((d - 1) / .16) ** 2) * deep * .32
        floor = np.maximum(bowl, -deep * (.95 if r < 50 else .6)) + (np.exp(-(d / .16) ** 2) * deep * .4 if r > 60 else 0)
        h[y0:y1, x0:x1] += floor * age
    h += a.fbm(16, 4) * 1.1
    lit, sky = a.light(h, (-.7, .24, .42), shadow=.92, reach=300)
    color = mix(np.broadcast_to(rgb('#a3a19d'), a.shape + (3,)), (rgb('#7d7c7e'), step(0, .9, a.fbm(420, 5)) * .8), (rgb('#c2beb6'), step(.4, 1.2, a.fbm(130, 5)) * .5))
    img = shaded(color * (1 + a.fbm(7, 2)[..., None] * .07), lit, sky, (1.25, 1.2, 1.12), (.15, .17, .24))
    view, = a.view(h, img)
    rocks = []
    for sprite in crowns(a.rng, rgb('#d0ccc4'), rgb('#3c3b40')):
        rocks.append(sprite.crop((0, 10, 96, 76)))
    view = a.scatter(view, np.full(a.shape, .5, np.float32), rocks, 1500, 3.2, np.clip(lit * 1.5, .25, 1), .5)
    finish('moon', view, a, rgb('#10131f'), .72, 1.1)


STAGES = ('grass', 'sand', 'canyon', 'clouds', 'ice', 'lava', 'moon')

if __name__ == '__main__':
    for name in sys.argv[1:] or STAGES:
        globals()[name]()
