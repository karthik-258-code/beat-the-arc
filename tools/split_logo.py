"""Splits docs/logo.png into the parts that move on the title screen.

The ball flies along the dashed line and breaks the last L, so that L is also drawn whole here.
Every part keeps its place in the logo: the numbers printed at the end go into src/flow/logoScene.ts.

Needs numpy, pillow and scipy. Run: python tools/split_logo.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/assets/art/logo'
SHARP = 4
# A point inside each loose part.
DASHES_LEFT = (0, 165, 325, 350)
DASHES_RIGHT = (1042, 86, 1254, 211)
BALL = (1318, 103)
CHUNKS = {'chunk-2': (1375, 228), 'chunk-3': (1340, 300)}
# The first chunk still touches the L, so it is cut along the crack.
CHUNK_1 = [(1244, 219), (1250, 236), (1257, 249), (1259, 264), (1271, 267), (1284, 264), (1297, 247), (1294, 204), (1252, 200)]
# The edge of the crack, which gets its outline back where the chunk was.
CRACK = [(1239, 221), (1246, 238), (1258, 254), (1253, 275), (1269, 270), (1284, 284)]
# The top of the whole L, traced from the one before it.
WHOLE = {
    'outline': [(1177.5, 255), (1210, 213), (1287.5, 219), (1287.5, 366), (1177.5, 366)],
    'side': [(1183, 257), (1208.5, 224), (1208.5, 366), (1183, 366)],
    'face': [(1217, 223), (1278.5, 228.5), (1278.5, 366), (1217, 366)],
}
PATCH = (1170, 205, 1296, 366)


def polygon(size, points, offset=(0, 0)):
    big = Image.new('L', (size[0] * SHARP, size[1] * SHARP))
    ImageDraw.Draw(big).polygon([((x - offset[0]) * SHARP, (y - offset[1]) * SHARP) for x, y in points], fill=255)
    return np.asarray(big.resize(size, Image.LANCZOS)) / 255


def save(name, rgba, mask=None):
    part = rgba.copy()
    if mask is not None:
        part[..., 3] = part[..., 3] * mask
    rows, columns = np.where(part[..., 3] > 2)
    box = (columns.min(), rows.min(), columns.max() + 1, rows.max() + 1)
    Image.fromarray(part.astype('uint8'), 'RGBA').crop(box).save(OUT / f'{name}.webp', quality=92, method=6)
    print(f"{name}: x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]}")


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    logo = np.asarray(Image.open(ROOT / 'docs/logo.png').convert('RGBA')).astype(float)
    size = (logo.shape[1], logo.shape[0])
    # Each soft edge belongs to the nearest solid part.
    parts, _ = ndimage.label(logo[..., 3] > 110)
    nearest = ndimage.distance_transform_edt(parts == 0, return_distances=False, return_indices=True)
    parts = parts[tuple(nearest)]
    middles = ndimage.center_of_mass(logo[..., 3] > 110, parts, range(1, parts.max() + 1))

    dashes = np.zeros(parts.shape, bool)
    for i, (y, x) in enumerate(middles, 1):
        if any(l <= x <= r and t <= y <= b for l, t, r, b in (DASHES_LEFT, DASHES_RIGHT)) and (parts == i)[logo[..., 3] > 110].sum() < 2500:
            dashes |= parts == i
    ball = parts == parts[BALL[1], BALL[0]]
    chunk_1 = polygon(size, CHUNK_1)
    save('dashes', logo, dashes)
    save('ball', logo, ball)
    save('chunk-1', logo, chunk_1)
    loose = dashes | ball
    for name, (x, y) in CHUNKS.items():
        save(name, logo, parts == parts[y, x])
        loose |= parts == parts[y, x]

    base = logo.copy()
    base[..., 3] *= ~loose * (1 - chunk_1)
    color = lambda l, t, r, b: np.median(logo[t:b, l:r, :3].reshape(-1, 3), axis=0)
    navy = color(1125, 280, 1130, 340)
    edge = Image.new('L', (size[0] * SHARP, size[1] * SHARP))
    ImageDraw.Draw(edge).line([(x * SHARP, y * SHARP) for x, y in CRACK], fill=255, width=7 * SHARP, joint='curve')
    edge = np.asarray(edge.resize(size, Image.LANCZOS)) / 255
    edge *= 1 - polygon(size, [(1217, 223), (1237, 224), (1246, 240), (1255, 254), (1243, 296), (1217, 302)])
    base[..., :3] += (navy - base[..., :3]) * edge[..., None]
    base[..., 3] = np.maximum(base[..., 3], edge * 255)
    save('base', base)

    left, top, right, bottom = PATCH
    patch = np.zeros((bottom - top, right - left, 4))
    for name, fill in (('outline', navy), ('side', color(1188, 342, 1204, 366)), ('face', color(1225, 342, 1270, 366))):
        shape = polygon((right - left, bottom - top), WHOLE[name], (left, top))
        patch[..., :3] += (fill - patch[..., :3]) * (shape[..., None] if name != 'outline' else 1)
        patch[..., 3] = np.maximum(patch[..., 3], shape * 255)
    Image.fromarray(patch.astype('uint8'), 'RGBA').save(OUT / 'whole-l.webp', quality=95, method=6)
    print(f'whole-l: x={left} y={top} width={right - left} height={bottom - top}')
