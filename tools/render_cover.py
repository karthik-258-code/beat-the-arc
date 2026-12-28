"""Renders the picture behind the title: one land at sunset that holds every stage of the game.

It uses the terrain tools of render_maps.py, but looks along the land instead of down on it.
Needs numpy, pillow and scipy. Run: python tools/render_cover.py [small]
"""
import sys
import time

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates

import render_maps as rm
from render_maps import blur, crowns, lerp, mix, rgb, step

SMALL = 'small' in sys.argv
IW, IH = (1280, 720) if SMALL else (2560, 1440)
# The land is WIDE by DEEP steps. Q is how finely it is worked out.
WIDE, DEEP = 2600, 3400
Q = .36 if SMALL else .72
rm.W = int(WIDE * Q)
CAMERA_X, CAMERA_Y, CAMERA_H = 1300, -90, 215
FOCAL = IW * .74
HORIZON = IH * .56
SUN = (-.80, .22, .40)
OUT = rm.OUT / 'cover.webp'


class Wide(rm.Land):
    def __init__(self, seed):
        super().__init__(seed, 0)
        self.fine = np.random.default_rng(seed + 1)
        self.shape = (int(DEEP * Q), rm.W)
        self.y, self.x = np.mgrid[0:self.shape[0], 0:rm.W].astype(np.float32) / Q

    def noise(self, size, squash=1.0):
        if size * Q <= 2:
            return np.zeros(self.shape, np.float32)
        # Detail that only the full size shows has its own chance, so the land is the same at both sizes.
        usual = self.rng
        if size * .36 <= 2:
            self.rng = self.fine
        out = super().noise(size * Q, squash)
        self.rng = usual
        return out

    def fbm(self, size, octaves=6, gain=.5, eroded=0.0, ridged=False):
        return super().fbm(size, octaves, gain, eroded * Q * Q, ridged)

    def warp(self, a, by, size):
        ox, oy = self.noise(size) * by, self.noise(size) * by
        return map_coordinates(a, ((self.y + oy) * Q, (self.x + ox) * Q), order=1, mode='nearest').astype(np.float32)


def build(a):
    """Heights and colors of the whole land."""
    x, z = a.x - CAMERA_X, a.y
    n = a.fbm(420, 7, .47, .3)
    fine = a.fbm(18, 3)

    # Rolling meadows.
    h = 34 + n * 46 + a.fbm(900, 3) * 24
    green = mix(np.broadcast_to(rgb('#74863f'), a.shape + (3,)), (rgb('#9aa052'), step(-.2, .7, a.fbm(230, 5))), (rgb('#b9a95f'), step(.3, 1.1, a.fbm(300, 5)) * .8), (rgb('#4c6a34'), step(.1, -.8, a.fbm(190, 5)) * .8))

    # The sea on the left, with a beach.
    coast = -330 - .16 * z + a.noise(520) * 170 + a.noise(150) * 38 + a.fbm(50, 3) * 6 - x
    land_side = step(10, -190, coast)
    h = lerp(4, h + 4, land_side)
    beach = step(-95, -25, coast)
    color = mix(green, (rgb('#dcc08e'), beach))
    sea = coast > 0

    # Red tables of rock on the right.
    where = step(430, 680, x + a.noise(300) * 110) * step(560, 880, z + a.noise(260) * 120) * step(2150, 1750, z)
    raw = a.warp(a.fbm(380, 6, .5, .2), 40, 150)
    tall = np.clip((raw + .28) * 1.5, 0, 1.25) * where
    shelf = tall * 6
    shelf = (np.floor(shelf) + step(.6, 1, shelf % 1)) / 6
    h = h + lerp(tall, shelf, .78) * 225
    layer = h + a.fbm(140, 4) * 6 + fine * 3
    red = mix(np.broadcast_to(rgb('#b4603b'), a.shape + (3,)), (rgb('#dc9d68'), .5 + .5 * np.sin(layer / 6.3) * np.sin(layer / 15 + 1)), (rgb('#80392a'), step(.55, .95, .5 + .5 * np.sin(layer / 10.3))))
    color = lerp(color, red, np.clip(step(.06, .2, tall) + where * .55, 0, 1)[..., None])

    # Snow peaks at the far end.
    peaks, size, amp, hold = np.zeros(a.shape, np.float32), 620, 1.0, 1.0
    for _ in range(8):
        ridge = (1 - np.abs(a.warp(a.noise(size), size * .15, size * .8))) ** 2
        peaks += ridge * amp * hold
        hold = np.clip(ridge * 1.5, 0, 1) * hold if size > 90 else hold
        size, amp = size / 2.05, amp * .5
    away = np.hypot((x + 130) / 620, (z - 2580) / 560) + a.noise(240) * .07
    summit = np.clip(1 - away, 0, 1) ** 1.25
    shoulder = np.exp(-(((x + 640) / 330) ** 2 + ((z - 2950) / 300) ** 2)) * .55 + np.exp(-(((x + 400) / 260) ** 2 + ((z - 2250) / 230) ** 2)) * .34
    rise = summit * 1.0 + shoulder
    alps = rise * (400 + peaks * 330)
    h = h + alps
    slope = np.hypot(*np.gradient(blur(h, 2 * Q))) * Q
    snow = step(200, 330, alps + a.fbm(90, 5) * 70) * step(2.6, 1.7, slope + fine * .35)
    stone = mix(np.broadcast_to(rgb('#6d6a70'), a.shape + (3,)), (rgb('#8d8580'), step(-.3, .8, a.fbm(60, 5))))
    color = mix(color, (rgb('#66704a'), step(20, 110, alps) * .8), (stone, step(120, 230, alps)), (rgb('#f2f5fa'), snow))

    # A volcano behind the red rock.
    d = np.hypot(x - 620, z - 2350) + a.noise(160) * 26
    cone = np.clip(1 - d / 520, 0, 1) ** 1.45 * 800
    cone = np.minimum(cone, 560 - np.clip(70 - d, 0, 70) * 1.6)
    h = np.maximum(h, cone + 30 + a.fbm(120, 6) * 20 * step(520, 300, d))
    ash = step(500, 380, d)
    color = mix(color, (rgb('#4a3c3d'), ash), (rgb('#2f272b'), ash * step(-.1, .7, a.fbm(110, 5)) * .7))
    angle = np.arctan2(z - 2350, x - 620)
    vein = np.abs(np.sin(angle * 3.5 + a.fbm(200, 4) * 1.5 + d / 160))
    lava = step(.17, .05, vein) * step(430, 130, d) * ash
    lava = np.maximum(lava, step(72, 50, d))
    return h, color * (1 + fine[..., None] * .09), sea, coast, lava, snow, alps, tall, ash, slope


def sky():
    y, x = np.mgrid[0:IH, 0:IW].astype(np.float32)
    up = np.clip((HORIZON - y) / HORIZON, -.05, 1)
    sun_x, sun_y = IW * .10, HORIZON - IH * .05
    out = mix(np.broadcast_to(rgb('#ffd9a0'), (IH, IW, 3)), (rgb('#f7a98a'), step(.05, .3, up)), (rgb('#b388ab'), step(.22, .55, up)), (rgb('#5a6ea6'), step(.45, .82, up)), (rgb('#31487f'), step(.72, 1.05, up)))
    far = np.hypot((x - sun_x) / IW, (y - sun_y) / IW)
    out = out + np.exp(-(far / .16) ** 1.1)[..., None] * np.array((.55, .36, .14), np.float32)
    # A pale moon, lit from the side of the sun.
    mx, my, r = IW * .865, IH * .165, IH * .078
    d = np.hypot(x - mx, y - my) / r
    rng = np.random.default_rng(4)
    spots = rng.uniform(-1, 1, (720, 1280)).astype(np.float32)
    spots = np.asarray(Image.fromarray(blur(spots, 720 / 70) * 12).resize((IW, IH), Image.BICUBIC))
    face = np.clip(.62 - (x - mx) / r * .55 + (y - my) / r * .12, .12, 1) * (1 + np.clip(spots, -1, 1) * .16)
    disc = step(1.02, .98, d)[..., None]
    out = lerp(out, lerp(out, np.array((1, .95, .88), np.float32), np.clip(face, 0, 1)[..., None] * .92), disc)
    # Streaks of high cloud.
    field = np.zeros((IH, IW), np.float32)
    size, amp = 520 * IW / 2560, 1.0
    for _ in range(6):
        grid = Image.fromarray(rng.uniform(-1, 1, (int(IH / size * 5) + 4, int(IW / size) + 4)).astype(np.float32))
        field += np.asarray(grid.resize((IW, IH), Image.BICUBIC)) * amp
        size, amp = size / 2, amp * .55
    streak = step(.25, 1.25, field) * step(.02, .2, up) * step(1.0, .5, up) * .75
    warm = lerp(np.array((1, .80, .66), np.float32), np.array((.86, .74, .84), np.float32), step(.1, .6, up)[..., None])
    return lerp(out, warm + np.exp(-(far / .3) ** 2)[..., None] * .15, streak[..., None])


def render():
    t0 = time.time()
    a = Wide(29)
    h, color, sea, coast, lava, snow, alps, tall, ash, slope = build(a)
    lit, open_sky = a.light(h * Q, SUN, shadow=.86, reach=620 * Q)
    img = color * (lit[..., None] * np.array((1.72, 1.20, .78), np.float32) + open_sky[..., None] * np.array((.30, .35, .50), np.float32))
    img = lerp(img, np.array((1.5, .52, .10), np.float32), lava[..., None])
    glow = blur(lava, 26 * Q)[..., None] * np.array((.8, .22, .04), np.float32)
    img += glow * (1 - lava[..., None])
    shallow = mix(np.broadcast_to(rgb('#8fb7ae'), a.shape + (3,)), (rgb('#4b8f9e'), step(10, 110, coast)), (rgb('#2c5f86'), step(100, 420, coast)))
    ripple = a.fbm(14, 3) * .5 + a.fbm(70, 3) * .5
    img = np.where(sea[..., None], shallow * (.86 + ripple[..., None] * .07), img)
    foam = np.exp(-((coast - 7 - a.fbm(60, 3) * 8) / 6) ** 2) * sea
    img = lerp(img, np.array((1, .93, .86), np.float32), foam[..., None] * .8)
    h[sea] = 3
    print(f'land {time.time() - t0:.0f} s', flush=True)

    back = sky()
    out, depth = back.copy(), np.full((IH, IW), 1e9, np.float32)
    top = np.full(IW, IH, np.float32)
    cols = np.arange(IW)
    across = (cols - IW / 2) / FOCAL
    dist, last = 105.0, None
    haze_near, haze_far = np.array((.98, .74, .58), np.float32), np.array((.72, .66, .80), np.float32)
    sun_side = np.exp(-((cols / IW - .10) / .34) ** 2)[:, None]
    haze = lerp(haze_far, haze_near, .25 + .75 * sun_side)
    while dist < DEEP - CAMERA_Y - 100:
        zz = np.full(IW, dist + CAMERA_Y, np.float32)
        xx = CAMERA_X + across * dist
        at = (zz * Q, np.clip(xx, 0, WIDE - 1) * Q)
        hh = map_coordinates(h, at, order=1, mode='nearest')
        y = HORIZON - (hh - CAMERA_H) / dist * FOCAL
        shade = np.stack([map_coordinates(img[..., i], at, order=1, mode='nearest') for i in range(3)], -1)
        water = map_coordinates(sea.astype(np.float32), at, order=0)
        if water.any():
            # The sea mirrors the sky above it, most of all toward the sun.
            mirror = back[np.clip((2 * HORIZON - y - IH * .02).astype(int), 0, IH - 1), cols]
            glint = np.exp(-((cols / IW - .10) / .055) ** 2) * (.5 + .5 * np.sin(zz * .9 + np.sin(xx * .35) * 3 + xx * .2))
            shine = np.clip(.30 + dist / 2600, 0, .82)
            shade = np.where(water[:, None] > 0, lerp(shade, mirror, shine) + glint[:, None] * np.array((.7, .45, .22), np.float32), shade)
        air = 1 - np.exp(-(max(dist - 260, 0) / 3300) ** 1.35)
        shade = lerp(shade, haze, air)
        seen = y < top
        if seen.any():
            lo, hi = np.maximum(np.ceil(y), 0).astype(int), np.minimum(np.ceil(top), IH).astype(int)
            before = shade if last is None else last
            for k in range(int((hi - lo)[seen].max(initial=0))):
                on = seen & (lo + k < hi)
                f = np.clip((lo[on] + k - y[on]) / np.maximum(top[on] - y[on], 1), 0, 1)[:, None]
                out[lo[on] + k, cols[on]] = lerp(shade[on], before[on], f)
                depth[lo[on] + k, cols[on]] = dist
        top = np.minimum(top, y)
        last = shade
        dist += max(.35, dist * (.0011 if not SMALL else .002))

    print(f'view {time.time() - t0:.0f} s', flush=True)
    picture = trees(a, out, depth, h, lit, coast, alps, tall, ash, slope, haze)
    finish(picture, depth)


def trees(a, out, depth, h, lit, coast, alps, tall, ash, slope, haze):
    rng = a.rng
    rows, cols = (rng.integers(40, 2900, 240000) * Q).astype(int), (rng.integers(0, WIDE, 240000) * Q).astype(int)
    wood = step(.12, .5, a.fbm(190, 4)) + .02
    fir = alps[rows, cols] > 25
    fits = (coast[rows, cols] < -110) & (alps[rows, cols] < 210) & (tall[rows, cols] < .05) & (ash[rows, cols] < .2) & (slope[rows, cols] < 1)
    keep = fits & (rng.uniform(0, 1, 240000) < wood[rows, cols])
    leafy, firs = crowns(rng, rgb('#8f9c4c'), rgb('#1f3a22')), crowns(rng, rgb('#74855c'), rgb('#1a2c2a'), pointed=True)
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    order = np.nonzero(keep)[0]
    order = order[np.argsort(-rows[order])]
    done = 0
    for i in order:
        r, c = rows[i], cols[i]
        dist = r / Q - CAMERA_Y
        sx = IW / 2 + (c / Q - CAMERA_X) / dist * FOCAL
        sy = HORIZON - (h[r, c] - CAMERA_H) / dist * FOCAL
        size = rng.uniform(9, 16) / dist * FOCAL
        if not (0 <= sx < IW and -size < sy < IH + size) or size < 2.2 or dist < 330:
            continue
        if depth[min(IH - 1, max(0, int(sy) - 1)), int(sx)] < dist * .97:
            continue
        sprite = (firs if fir[i] else leafy)[rng.integers(8)]
        px = max(3, int(size))
        sprite = sprite.resize((px, max(3, int(px * sprite.height / sprite.width))), Image.LANCZOS)
        s = np.asarray(sprite, np.float32).copy()
        sun = .32 + .62 * min(1, float(lit[r, c]) * 1.6)
        s[..., :3] = s[..., :3] / 255 * np.array((1.30, 1.10, .84)) * sun
        air = 1 - np.exp(-(max(dist - 260, 0) / 3300) ** 1.35)
        s[..., :3] = np.clip(lerp(s[..., :3], haze[int(sx)], air), 0, 1) * 255
        sprite = Image.fromarray(s.astype(np.uint8), 'RGBA')
        # Its shadow falls away from the sun.
        wide = max(3, int(px * 1.7))
        flat = max(2, int(px * .42))
        under = Image.new('RGBA', (wide, flat), (28, 30, 38, 0))
        under.putalpha(rm._oval(wide, flat).point(lambda v: int(v * .5 * (1 - air))))
        if sx - px * .3 > 0 and sy - flat * .6 > 0:
            im.alpha_composite(under, (int(sx - px * .3), int(sy - flat * .6)))
        px0, py0 = int(sx - sprite.width / 2), int(sy - sprite.height + 2)
        if px0 < 0 or py0 < 0:
            continue
        im.alpha_composite(sprite, (px0, py0))
        done += 1
    print(done, 'trees')
    return np.asarray(im.convert('RGB'), np.float32) / 255


def finish(img, depth):
    rng = np.random.default_rng(8)
    y, x = np.mgrid[0:IH, 0:IW].astype(np.float32)
    # Low clouds lying between the far hills and the peaks.
    field = np.zeros((IH, IW), np.float32)
    size, amp = 300 * IW / 2560, 1.0
    for _ in range(7):
        grid = Image.fromarray(rng.uniform(-1, 1, (int(IH / size * 2.6) + 4, int(IW / size) + 4)).astype(np.float32))
        field += np.asarray(grid.resize((IW, IH), Image.BICUBIC)) * amp
        size, amp = size / 2, amp * .56
    band = np.exp(-((y - (HORIZON - IH * .055)) / (IH * .05)) ** 2)
    fog = step(-.35, 1.0, field + band * 1.15 - .55) * band * step(1500, 2300, depth)
    img = lerp(img, np.array((1, .86, .78), np.float32), np.clip(fog, 0, 1)[..., None] * .85)
    # Smoke over the volcano.
    vx, vy = IW / 2 + 620 / 2440 * FOCAL, HORIZON - 350 / 2440 * FOCAL
    t = np.clip((vy - y) / (IH * .30), 0, 1.4)
    drift = vx + t * IW * .05 + field * IW * .012 * (.4 + t)
    plume = np.exp(-((x - drift) / (IW * (.008 + .035 * t))) ** 2) * step(0, .05, t) * step(1.25, .5, t) * (.72 + field * .3) * (depth > 2100)
    img = lerp(img, lerp(np.array((.86, .50, .38), np.float32), np.array((.52, .45, .56), np.float32), np.clip(t * 1.5, 0, 1)[..., None]), np.clip(plume, 0, 1)[..., None] * .8)
    # Light from the sun spills over everything near it.
    far = np.hypot((x - IW * .10) / IW, (y - HORIZON + IH * .05) / IW)
    img = img + np.exp(-(far / .2) ** 1.3)[..., None] * np.array((.26, .15, .05), np.float32)
    img = img / (1 + np.maximum(img - .72, 0) * .75)
    img = np.clip((img - .5) * 1.08 + .5, 0, 1)
    img *= (1 - .22 * step(.45, 1.0, np.hypot((x / IW - .5) * 1.1, y / IH - .5)))[..., None]
    img += rng.normal(0, .008, (IH, IW, 1))
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1, 35, 2))
    # Rendered larger than it is saved, which smooths every edge.
    im.resize((IW * 3 // 4, IH * 3 // 4), Image.LANCZOS).save(OUT, quality=82, method=6)
    print(OUT.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    render()
