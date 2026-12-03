"""Rebuild only Xiaojiang's three 48fps transition atlases (not part of Hexo).

Dependencies: numpy==2.2.6, opencv-python-headless==4.12.0.88, Pillow==11.3.0.
Run: python scripts/build-pet-smooth.py
"""
import json
import re
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'source/img/pet/field-notes'
SOURCE = ROOT / '规划/原型/assets/pet/field-notes'
CELL = 160
ORIGINAL = 320
KEYS = ('book-part', 'book-wide', 'page-raised', 'arm-shoulder', 'arm-diagonal', 'arm-down', 'squat', 'seat')
# These authored poses are inserted before doing the smaller motions between them.
WAYPOINTS = {
    (24, 5): ('book-part', 'book-wide'), (5, 7): ('page-raised',),
    (27, 26): ('arm-shoulder', 'arm-diagonal'), (27, 21): ('arm-down',),
    (43, 30): ('squat',), (30, 17): ('seat',),
}
Y, X = np.mgrid[:CELL, :CELL].astype('float32')
GRID = np.dstack([X, Y])
GRID.flags.writeable = False


def load_alignment():
    """Bake in the same shoe alignment that CSS applies to the old artwork."""
    css = (ROOT / 'themes/notebook/source/css/pet.css').read_text()
    shifts = {}
    for selector, x, y in re.findall(r'([^{}]+)\.pet-sprite\s*\{ translate: ([\d.]+)%? ([\d.]+)%?; }', css):
        for n in re.findall(r'\[data-pose="(\d+)"\]', selector):
            shifts[int(n)] = (float(x) * ORIGINAL / 100, float(y) * ORIGINAL / 100)
    return shifts


@lru_cache(maxsize=None)
def sheet(name):
    return Image.open(OUTPUT / f'{name}.webp').convert('RGBA')


def tile(image, index, cols):
    x, y = (index % cols) * ORIGINAL, (index // cols) * ORIGINAL
    return image.crop((x, y, x + ORIGINAL, y + ORIGINAL))


def premultiplied(image, shift):
    rgba = np.asarray(image, dtype='float32') / 255
    rgba[:, :, :3] *= rgba[:, :, 3:]
    if any(shift):
        x, y = shift
        rgba = cv2.warpAffine(rgba, np.float32([[1, 0, x], [0, 1, y]]), (ORIGINAL, ORIGINAL))
    out = cv2.resize(rgba, (CELL, CELL), interpolation=cv2.INTER_AREA)
    out.flags.writeable = False
    return out


def picture(data):
    alpha = data[:, :, 3:]
    rgb = np.divide(data[:, :, :3], alpha, out=np.zeros_like(data[:, :, :3]), where=alpha > .002)
    return Image.fromarray(np.round(np.clip(np.concatenate([rgb, alpha], axis=2), 0, 1) * 255).astype('uint8'))


def warp(array, coords):
    return cv2.remap(array, coords, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def interpolate(a, b, samples):
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(0)

    def gray(rgba):
        neutral = rgba[:, :, :3] + .28 * (1 - rgba[:, :, 3:])
        return np.uint8(np.clip(cv2.cvtColor(neutral, cv2.COLOR_RGB2GRAY) * 255, 0, 255))

    ga, gb = gray(a), gray(b)
    ab, ba = dis.calc(ga, gb, None), dis.calc(gb, ga, None)
    ab.flags.writeable = ba.flags.writeable = False

    def inverse(field, ratio):
        coords = GRID - field * ratio
        for _ in range(3):
            coords = GRID - warp(field, coords) * ratio
        return coords

    def confidence(field, back):
        return 1 / (1 + .12 * np.linalg.norm(field + warp(back, GRID + field), axis=2) ** 2)

    ac, bc = confidence(ab, ba), confidence(ba, ab)
    ac.flags.writeable = bc.flags.writeable = False
    for t in samples:
        ma, mb = inverse(ab, t), inverse(ba, 1 - t)
        ap, bp = warp(a, ma), warp(b, mb)
        # Bidirectional consistency favors the most credible drawing in occluded
        # areas. Resample premultiplied pixels so hidden RGB cannot bleed at edges.
        wa = (1 - t) * warp(ac, ma) * (.25 + .75 * ap[:, :, 3])
        wb = t * warp(bc, mb) * (.25 + .75 * bp[:, :, 3])
        mix = (wb / (wa + wb + 1e-6))[:, :, None]
        yield picture(ap * (1 - mix) + bp * mix)


def main():
    cv2.setNumThreads(1)
    script = (ROOT / 'themes/notebook/source/js/pet.js').read_text()
    cols = int(re.search(r'const SMOOTH_COLUMNS = (\d+);', script)[1])
    groups = json.loads(re.search(r'const SMOOTH_EDGES = (\{.*?\});', script, re.S)[1])
    shifts = load_alignment()
    assert all(pose in shifts for pose in (5, 17, 18, 27, 30, 43))
    originals = Image.open(SOURCE / 'smooth-keys.png').convert('RGBA')
    assert originals.size == (len(KEYS) * ORIGINAL, ORIGINAL)

    @lru_cache(maxsize=None)
    def frame(n):
        if isinstance(n, str):
            return premultiplied(tile(originals, KEYS.index(n), len(KEYS)), (0, 0))
        name, index, columns = (('actions', n, 4) if n < 20 else ('transitions', n - 20, 4) if n < 36
                                else ('nap', n - 42, 2) if n < 44 else ('yawn', n - 46, 2))
        return premultiplied(tile(sheet(name), index, columns), shifts.get(n, (0, 0)))

    for name, edges in groups.items():
        total = sum(count for _, _, count in edges)
        atlas = Image.new('RGBA', (cols * CELL, ((total + cols - 1) // cols) * CELL))
        index = 0
        seen = set()
        for a, b, count in edges:
            assert a != b and tuple(sorted((a,b))) not in seen
            seen.add(tuple(sorted((a,b))))
            anchors = [a, *WAYPOINTS.get((a, b), ()), b]
            boundaries = [round(i * (count + 1) / (len(anchors) - 1)) for i in range(len(anchors))]
            for i, (left, right) in enumerate(zip(anchors, anchors[1:])):
                slots = boundaries[i + 1] - boundaries[i]
                frames = list(interpolate(frame(left), frame(right), [j / slots for j in range(1, slots)]))
                if right != b:
                    frames.append(picture(frame(right)))
                for img in frames:
                    atlas.paste(img, ((index % cols) * CELL, (index // cols) * CELL))
                    index += 1
        assert index == total
        out = OUTPUT / f'{name}-48.webp'
        atlas.save(out, quality=86, alpha_quality=100, method=6)
        print(f'{out.name}: {total} unique slots, {atlas.width}×{atlas.height}, {out.stat().st_size / 1024:.0f} KiB')


if __name__ == '__main__':
    main()
